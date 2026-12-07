'use strict';

/**
 * 跨平台打开浏览器（授权登录用）。
 */

const { spawn } = require('node:child_process');

function openBrowser(url) {
  const platform = process.platform;
  const opener =
    platform === 'win32'
      ? { cmd: 'cmd', args: ['/c', 'start', '""', url.replace(/&/g, '^&')] }
      : platform === 'darwin'
        ? { cmd: 'open', args: [url] }
        : { cmd: 'xdg-open', args: [url] };

  return new Promise((resolve) => {
    try {
      const child = spawn(opener.cmd, opener.args, { detached: true, stdio: 'ignore' });
      child.on('error', () => resolve(false));
      child.unref();
      resolve(true);
    } catch {
      resolve(false);
    }
  });
}

module.exports = { openBrowser };
