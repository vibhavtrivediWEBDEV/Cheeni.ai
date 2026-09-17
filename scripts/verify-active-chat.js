const path = require('path');
const { app } = require('electron');

app.setName('smartyai');
app.setPath('userData', path.join(app.getPath('appData'), 'smartyai'));

app.whenReady().then(async () => {
  const { chatWithGLM } = require('../chat-service');
  const response = await chatWithGLM('Reply with only the word OK.', [], 'en', 'chat');
  if (!String(response).trim()) throw new Error('GLM returned an empty response');
  console.log(`Active desktop chat verified (${String(response).trim().length} response characters)`);
  app.exit(0);
}).catch(error => {
  console.error(error.message);
  app.exit(1);
});