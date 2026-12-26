/*---------------------------------------------------------------------------------------------
 *  Copyright (c) https://awesomeyou.io and contributors. All rights reserved.
 *  Licensed under the GNU Affero General Public License v3.0. See https://github.com/wellwelwel/awesomeyou/blob/main/LICENSE for license information.
 *--------------------------------------------------------------------------------------------*/

import type { MaintainerInfo } from '@site/src/@types/maintainers';
import type {
  ProcessedProject,
  ProjectOptions,
  ProjectStats,
  RawProject,
} from '@site/src/@types/projects';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { env } from 'node:process';
import { listFiles, sleep } from 'poku';
import {
  getCurrentDate,
  shouldUpdateFile,
} from '@site/tools/helpers/dates.mjs';
import { getHiddenReason } from '@site/tools/helpers/hidden-reason.mjs';
import {
  getProjectFile,
  projectsPath,
} from '@site/tools/helpers/published-projects.mjs';
import { warn } from '@site/tools/helpers/warn.mjs';

const require = createRequire(import.meta.url);
const { extractRepository } =
  require('@site/src/helpers/extract-repository') as {
    extractRepository: (url: string) => {
      organization: string;
      repository: string;
    };
  };
const { processProject } = require('@site/src/helpers/generate-stats') as {
  processProject: (
    options: ProjectOptions,
    cb: (data: {
      repository: string;
      organization: string;
      results: ProjectStats;
    }) => unknown
  ) => Promise<void>;
};

const mainRegistry =
  'https://raw.githubusercontent.com/wellwelwel/awesomeyou/main/static/maintainers';

const listGeneratedFiles = () => listFiles(projectsPath, { filter: /\.json$/ });

const removeUnregisteredProjects = async (
  registeredProjects: ProjectOptions[]
): Promise<void> => {
  const registeredFiles = new Set(
    registeredProjects.map(({ repository }) => getProjectFile(repository))
  );
  const generatedFiles = await listGeneratedFiles();
  const unregisteredFiles = generatedFiles.filter(
    (file) => !registeredFiles.has(file)
  );

  await Promise.all(unregisteredFiles.map((file) => rm(file)));
};

const isRegisteredBy = async (
  username: string,
  file: string
): Promise<boolean> => {
  const response = await fetch(
    `${mainRegistry}/${encodeURIComponent(username)}/projects.json`
  );

  if (!response.ok) return false;

  const { projects }: RawProject = await response.json();

  return projects.some(({ repository }) => getProjectFile(repository) === file);
};

const isRegisteredOnMain = async (
  { maintainers }: ProcessedProject,
  file: string
): Promise<boolean> => {
  if (env.GITHUB_REF === 'refs/heads/main') return true;

  const registrations = await Promise.all(
    maintainers.map(({ username }) => isRegisteredBy(username, file))
  );

  return registrations.includes(true);
};

const findHiddenProject = async (file: string) => {
  const project: ProcessedProject = JSON.parse(await readFile(file, 'utf8'));
  const reason = getHiddenReason(project.stats);

  if (!reason || !(await isRegisteredOnMain(project, file))) return;

  return {
    file,
    reason,
    name: `${project.organization}/${project.repository}`,
  };
};

const hideProjects = async (): Promise<void> => {
  const generatedFiles = await listGeneratedFiles();
  const results = await Promise.all(generatedFiles.map(findHiddenProject));
  const hiddenProjects = results.filter((result) => result !== undefined);

  await Promise.all(hiddenProjects.map(({ file }) => rm(file)));

  hiddenProjects.forEach(({ name, reason }) =>
    warn(`${name} não será exibido no site (${reason}).`)
  );
};

const files = await listFiles('./static/maintainers/', {
  filter: /projects\.json/,
});

const maintainers: { infos: MaintainerInfo; raw: RawProject }[] =
  await Promise.all(
    files.map(async (file) => ({
      infos: JSON.parse(
        await readFile(
          `static/assets/json/maintainers/${file.split('/')[2]}/infos.json`,
          'utf8'
        )
      ),
      raw: JSON.parse(await readFile(file, 'utf8')),
    }))
  );

const mappedProjects = new Map();

await mkdir(projectsPath, { recursive: true });
await removeUnregisteredProjects(
  maintainers.flatMap(({ raw }) => raw.projects)
);

for (const maintainer of maintainers) {
  const { raw, infos } = maintainer;

  for (const project of raw.projects) {
    const { organization, repository } = extractRepository(project.repository);
    const key = `${organization}/${repository}`;
    const currentDate = getCurrentDate();
    const file = getProjectFile(project.repository);

    if (env.RESET_CACHE !== '1' && !(await shouldUpdateFile(file, 1))) continue;

    const processedInfos = {
      bio: infos.bio?.trim() || undefined,
      blog: infos.blog?.trim() || undefined,
      location: infos.location?.trim() || undefined,
      name: infos.name.trim(),
      username: infos.username,
    };

    if (mappedProjects.has(key)) {
      const currentProject = mappedProjects.get(key)!;

      mappedProjects.set(key, {
        ...currentProject,
        maintainers: [...currentProject.maintainers, processedInfos],
      });

      continue;
    }

    await processProject(project, async ({ results }) => {
      console.log('Creating stats for', key);

      const processedProject: ProcessedProject = {
        organization,
        repository,
        categories: project.categories,
        description: project.description,
        languages: project.languages,
        madeInBrazil: project.madeInBrazil,
        message: project.message,
        name: project.name,
        url: project.repository,
        chocolatey: project.chocolatey,
        homebrew: project.homebrew,
        npm: project.npm,
        pypi: project.pypi,
        vscode: project.vscode,
        packagist: project.packagist,
        stats: results,
        maintainers: [processedInfos],
        updatedAt: currentDate,
      };

      mappedProjects.set(key, processedProject);
    });

    await sleep(100);
  }
}

const projects = [...mappedProjects.values()];

await Promise.all(
  projects.map(async (project) => {
    const base = `${projectsPath}/${project.organization}`;

    await mkdir(base, { recursive: true });
    await writeFile(
      `${base}/${project.repository}.json`,
      JSON.stringify(project, null, 0)
    );
  })
);

await hideProjects();
