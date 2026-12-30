const { contextBridge, ipcRenderer: r } = require('electron');
const call = n => (...a) => r.invoke(n, ...a);
contextBridge.exposeInMainWorld('api', {
  init: call('init'), settings: call('settings'), tree: call('tree'),
  loadBoard: call('board:load'), saveBoard: call('board:save'),
  readNote: call('note:read'), writeNote: call('note:write'), flush: jobs => r.sendSync('flush', jobs),
  create: call('create'), rename: call('rename'), move: call('move'), trash: call('trash'), search: call('search'),
  asset: call('asset'), importMd: call('import'), reveal: call('reveal'), chooseRoot: call('chooseRoot'),
  copy: call('copy'), paste: call('paste'), external: call('external'),
  shells: call('term:shells'), termOpen: call('term:open'),
  termWrite: (i, d) => r.send('term:write', i, d), termResize: (i, c, w) => r.send('term:resize', i, c, w), termKill: i => r.send('term:kill', i),
  onTermData: f => r.on('term:data', (e, i, d) => f(i, d)), onTermExit: f => r.on('term:exit', (e, i, c) => f(i, c))
});
