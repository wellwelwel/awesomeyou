/*---------------------------------------------------------------------------------------------
 *  Copyright (c) https://awesomeyou.io and contributors. All rights reserved.
 *  Licensed under the GNU Affero General Public License v3.0. See https://github.com/wellwelwel/awesomeyou/blob/main/LICENSE for license information.
 *--------------------------------------------------------------------------------------------*/

import { env } from 'node:process';

const escapeWorkflowCommand = (message: string): string =>
  message.replace(/[%\r\n]/g, (character) => encodeURIComponent(character));

export const warn = (message: string): void => {
  if (env.GITHUB_ACTIONS !== 'true') {
    console.log(`⚠️ ${message}`);
    return;
  }

  console.log(`::warning::${escapeWorkflowCommand(message)}`);
};
