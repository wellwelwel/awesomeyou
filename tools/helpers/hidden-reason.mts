/*---------------------------------------------------------------------------------------------
 *  Copyright (c) https://awesomeyou.io and contributors. All rights reserved.
 *  Licensed under the GNU Affero General Public License v3.0. See https://github.com/wellwelwel/awesomeyou/blob/main/LICENSE for license information.
 *--------------------------------------------------------------------------------------------*/

import type { ProjectStats } from '@site/src/@types/projects';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { isKnownActivity } =
  require('@site/src/helpers/services/stats/commits') as {
    isKnownActivity: (activity: string) => boolean;
  };

const MINIMUM_SCORE = 200;

const isReliable = ({
  commits,
  contributors,
  forks,
  npm,
  stars,
}: ProjectStats): boolean =>
  isKnownActivity(commits) &&
  [contributors, forks, npm, stars].every((metric) => metric?.value !== 0);

export const getHiddenReason = (stats: ProjectStats): string | undefined => {
  const { commits, issues, license, score } = stats;

  if (commits === 'repo not found')
    return 'repositório não encontrado no GitHub';

  if (license.includes('not specified')) return 'licença não especificada';
  if (score >= MINIMUM_SCORE || !isReliable(stats)) return;

  return `pontuação ${score}, mínimo ${MINIMUM_SCORE}, último commit: ${commits}, issues abertas: ${issues.value}`;
};
