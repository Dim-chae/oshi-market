import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

const require=createRequire(import.meta.url);
test('clean installations resolve patched transitive dependencies including the prerelease Miniflare parent',()=>{
 const miniflare=createRequire(require.resolve('miniflare'));
 const minifier=createRequire(require.resolve('@node-minify/core'));
 const [major,minor,patch]=miniflare('undici/package.json').version.split('.').map(Number);
 assert.ok(major===7&&(minor>30||(minor===30&&patch>=1)),'Miniflare must use patched Undici 7');
 const [globMajor,globMinor,globPatch]=minifier('glob/package.json').version.split('.').map(Number);
 assert.ok(globMajor>13||(globMajor===13&&globMinor===0&&globPatch>=7),'minifier must use patched glob');
 const version=(name)=>require(`${name}/package.json`).version.split('.').map(Number);
 const atLeast=(actual,wanted)=>actual[0]>wanted[0]||(actual[0]===wanted[0]&&(actual[1]>wanted[1]||(actual[1]===wanted[1]&&actual[2]>=wanted[2])));
 assert.ok(atLeast(version('cross-spawn'),[7,1,1]),'cross-spawn must include the Windows command injection fix (GHSA-w3gc-668g-rf8f)');
 assert.ok(atLeast(version('minimatch'),[11,0,10]),'minimatch must include the cache-key fix (GHSA-3924-r96c-gp9w)');
 assert.ok(atLeast(version('ws'),[8,23,0]),'ws must include the ping/pong memory fix');
 assert.ok(atLeast(version('next'),[16,4,6]),'Next.js must include the current security patches');
 const [yamlMajor,yamlMinor,yamlPatch]=require('yaml/package.json').version.split('.').map(Number);
 assert.ok(yamlMajor===2&&(yamlMinor>8||(yamlMinor===8&&yamlPatch>=3)),'workflow YAML parser must include the nesting fix');
});
test('high dependency advisories prevent the deploy prerequisite job from succeeding',()=>{
 const workflow=parse(readFileSync(new URL('../.github/workflows/deploy.yml',import.meta.url),'utf8'));
 const audit=workflow.jobs.check.steps.find(step=>step.run==='npm audit --audit-level=high');
 assert.ok(audit);assert.notEqual(audit['continue-on-error'],true);
 assert.equal(workflow.jobs.deploy.needs,'check');
});
