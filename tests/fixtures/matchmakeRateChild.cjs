// Real Colyseus process so /matchmake is the route the transport actually serves.
// Transpile the checked-in source so CI can run this before the production build.
const fs = require('node:fs');
const path = require('path');
const ts = require('../../server/node_modules/typescript');
require.extensions['.ts'] = (module, filename) => {
  const result = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, useDefineForClassFields: false },
    fileName: filename,
  });
  module._compile(result.outputText, filename);
};

const { Server } = require(require.resolve('@colyseus/core', { paths: [path.join(__dirname, '../../server/src')] }));
const listen = Server.prototype.listen;
Server.prototype.listen = async function (...args) {
  const result = await listen.apply(this, args);
  // Let index.ts finish installing its HTTP limiter before reporting readiness.
  setImmediate(() => process.send({ ready: this.transport.server.address().port }));
  return result;
};

require('../../server/src/index.ts');
