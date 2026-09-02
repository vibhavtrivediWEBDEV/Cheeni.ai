const { app } = require('electron');

app.whenReady().then(async () => {
  const { testConnection } = require('../chat-service');
  const connected = await testConnection();

  console.log(connected ? 'LOCAL_GLM_OK' : 'LOCAL_GLM_FAILED');
  app.exit(connected ? 0 : 1);
}).catch(error => {
  console.error(error.message);
  app.exit(1);
});