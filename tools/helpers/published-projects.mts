/*---------------------------------------------------------------------------------------------
 *  Copyright (c) https://awesomeyou.io and contributors. All rights reserved.
 *  Licensed under the GNU Affero General Public License v3.0. See https://github.com/wellwelwel/awesomeyou/blob/main/LICENSE for license information.
 *--------------------------------------------------------------------------------------------*/

import type { ProjectOptions } from '@site/src/@types/projects';
import { access } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { extractRepository } =
  require('@site/src/helpers/extract-repository') as {
    extractRepository: (url: string) => {
      organization: string;
      repository: string;
    };
  };

export const projectsPath = 'static/assets/json/projects';

export const getProjectFile = (url: string): string => {
  const { organization, repository } = extractRepository(url);

  return `${projectsPath}/${organization}/${repository}.json`;
};

const isPublished = async ({
  repository,
}: ProjectOptions): Promise<boolean> => {
  const file = getProjectFile(repository);

  try {
    await access(file);

    return true;
  } catch {
    return false;
  }
};

export const filterPublished = async (
  projects: ProjectOptions[]
): Promise<ProjectOptions[]> => {
  const published = await Promise.all(projects.map(isPublished));

  return projects.filter((_, index) => published[index]);
};
