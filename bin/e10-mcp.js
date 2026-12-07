#!/usr/bin/env node
'use strict';

/**
 * e10-mcp：以 MCP Server 方式启动（stdio），供 Claude Desktop / WorkBuddy 等宿主调用。
 */

const { startMcp } = require('../src/mcp/server');

startMcp();
