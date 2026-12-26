/*---------------------------------------------------------------------------------------------
 *  Copyright (c) https://awesomeyou.io and contributors. All rights reserved.
 *  Licensed under the GNU Affero General Public License v3.0. See https://github.com/wellwelwel/awesomeyou/blob/main/LICENSE for license information.
 *--------------------------------------------------------------------------------------------*/

import type { ProcessedMaintainer } from '@site/src/@types/maintainers';
import type {
  ProjectOptions,
  ProjectStats,
  RawProject,
} from '@site/src/@types/projects';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { env } from 'node:process';
import { getCurrentDate, shouldUpdateFile } from './helpers/dates.mjs';
import { filterPublished } from './helpers/published-projects.mjs';
import { warn } from './helpers/warn.mjs';

const require = createRequire(import.meta.url);
const {
  commitsByMaintainer,
} = require('@site/src/helpers/services/stats/commits-by-maintainer.js');
const {
  extractRepository,
} = require('@site/src/helpers/extract-repository.js');

const base = './static/assets/json/maintainers/_cache';
const filePath = `${base}/infos.json`;
const currentDate = getCurrentDate();
const maintainersDir = resolve('./static/maintainers');

const readPublishedProjects = async (
  username: string
): Promise<[string, ProjectOptions[]]> => {
  const projectsFile = join(maintainersDir, username, 'projects.json');
  const { projects }: RawProject = JSON.parse(
    await readFile(projectsFile, 'utf8')
  );

  return [username, await filterPublished(projects)];
};

const processMaintainers = async (): Promise<
  ProcessedMaintainer[] | undefined
> => {
  const dirents = await readdir(maintainersDir, { withFileTypes: true });
  const maintainersCached: { maintainers: ProcessedMaintainer[] } =
    await (async () => {
      try {
        return JSON.parse(await readFile(filePath, 'utf8'));
      } catch (error) {
        return { maintainers: [] };
      }
    })();
  const projectsByMaintainer = new Map(
    (
      await Promise.all(
        dirents
          .filter((dirent) => dirent.isDirectory())
          .map((dirent) => readPublishedProjects(dirent.name))
      )
    ).filter(([, projects]) => projects.length > 0)
  );
  const maintainerDirs = [...projectsByMaintainer.keys()];
  const publishedRepositories = new Set(
    [...projectsByMaintainer.values()]
      .flat()
      .map(({ repository }) => repository)
  );
  const cachedCommits = new Map(
    maintainersCached.maintainers.flatMap(({ username, projects }) =>
      projects.map(({ repository, commits }): [string, number] => [
        `${username}:${repository}`,
        commits,
      ])
    )
  );
  const hasHiddenProjects = maintainersCached.maintainers.some(({ projects }) =>
    projects.some(({ repository }) => !publishedRepositories.has(repository))
  );
  const needsRecreating =
    hasHiddenProjects || (await shouldUpdateFile(filePath, 1));
  const missingMaintainers: string[] = await (async () => {
    if (needsRecreating) return [];

    const mapped: string[] = maintainersCached.maintainers.map(
      (maintainer) => maintainer.username
    );

    return maintainerDirs.filter((maintainer) => !mapped.includes(maintainer));
  })();
  const needsUpdating = missingMaintainers.length > 0;

  if (env.RESET_CACHE !== '1' && !needsRecreating && !needsUpdating) return;

  console.log('Caching maintainer infos');

  const maintainers: ProcessedMaintainer[] = [];
  const toRecreate = needsUpdating ? missingMaintainers : maintainerDirs;

  if (needsUpdating) maintainers.push(...maintainersCached.maintainers);

  const resolveCommits = async (
    username: string,
    url: string
  ): Promise<number> => {
    const { organization, repository } = extractRepository(url);

    try {
      return (await commitsByMaintainer(organization, repository, username))
        .value;
    } catch (error) {
      const commits = cachedCommits.get(`${username}:${url}`);

      if (commits === undefined) throw error;

      warn(
        `Não foi possível atualizar os commits de ${username} em ${organization}/${repository}. O último valor conhecido (${commits}) foi mantido.`
      );

      return commits;
    }
  };

  for (const username of toRecreate) {
    const publishedProjects = projectsByMaintainer.get(username)!;
    const maintainerInfos = JSON.parse(
      await readFile(
        `./static/assets/json/maintainers/${username}/infos.json`,
        'utf8'
      )
    );

    const resolvedProjects = await Promise.all(
      publishedProjects.map(async (project) => {
        const { organization, repository } = extractRepository(
          project.repository
        );

        const statsContents = await readFile(
          `./static/assets/json/projects/${organization}/${repository}.json`,
          'utf8'
        );
        const stats: ProjectStats = JSON.parse(statsContents).stats;

        return {
          ...project,
          commits: await resolveCommits(username, project.repository),
          stats,
        };
      })
    );

    resolvedProjects.sort((a, b) => b.commits - a.commits);

    maintainers.push({
      ...maintainerInfos,
      username,
      projects: resolvedProjects,
    });
  }

  return maintainers;
};

const processedMaintainers = await processMaintainers();

if (processedMaintainers) {
  const cache = {
    maintainers: processedMaintainers,
    updatedAt: currentDate,
  };

  await mkdir(base, { recursive: true });
  await writeFile(filePath, JSON.stringify(cache, null, 0));
}
