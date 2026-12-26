/*---------------------------------------------------------------------------------------------
 *  Copyright (c) https://awesomeyou.io and contributors. All rights reserved.
 *  Licensed under the GNU Affero General Public License v3.0. See https://github.com/wellwelwel/awesomeyou/blob/main/LICENSE for license information.
 *--------------------------------------------------------------------------------------------*/

import type { ProjectStats } from '@site/src/@types/projects';
import { describe, it, strict } from 'poku';
import { getHiddenReason } from '@site/tools/helpers/hidden-reason.mjs';

const healthy: ProjectStats = {
  license: 'MIT',
  stars: { value: 150, label: '150' },
  forks: { value: 20, label: '20' },
  issues: { value: 3, label: '3' },
  closedIssues: { value: 10, label: '10' },
  contributors: { value: 5, label: '5' },
  commits: 'Hoje',
  repositoryDependents: { value: 0, label: '0' },
  score: 200,
};
const failed = { value: 0, label: '0' };

const kept: Record<string, ProjectStats> = {
  'reaches the minimum score': healthy,
  'is stable, without recent activity': {
    ...healthy,
    commits: 'Fevereiro 2020',
    score: 12475,
  },
  'lost score because the activity could not be read': {
    ...healthy,
    commits: 'inaccessible',
    score: 0,
  },
  'lost score because the stars could not be read': {
    ...healthy,
    stars: failed,
    score: 50,
  },
  'lost score because the npm downloads could not be read': {
    ...healthy,
    npm: failed,
    score: 190,
  },
};

const hidden: Record<string, { stats: ProjectStats; reason: RegExp }> = {
  'is below the minimum score': {
    stats: { ...healthy, score: 199 },
    reason: /pontuação 199/,
  },
  'no longer has a license': {
    stats: { ...healthy, license: 'not specified', score: 5000 },
    reason: /licença/,
  },
  'no longer has a repository': {
    stats: {
      ...healthy,
      license: 'repo not found',
      commits: 'repo not found',
      stars: failed,
      forks: failed,
      contributors: failed,
      score: 0,
    },
    reason: /repositório não encontrado/,
  },
};

describe('Projects that stay on the site', () => {
  for (const [situation, stats] of Object.entries(kept))
    it(`Keeps a project that ${situation}`, () => {
      strict.strictEqual(getHiddenReason(stats), undefined);
    });
});

describe('Projects that leave the site', () => {
  for (const [situation, { stats, reason }] of Object.entries(hidden))
    it(`Explains why a project that ${situation} is hidden`, () => {
      strict.match(String(getHiddenReason(stats)), reason);
    });
});
