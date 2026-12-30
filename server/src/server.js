import 'dotenv/config';
import { connectDatabase } from './config/db.js';
import app from './app.js';

const port = Number(process.env.PORT || 5000);

connectDatabase()
  .then(() => {
    app.listen(port, '0.0.0.0', () => {
      console.log(`UTSAV API listening on port ${port}`);
    });
  })
  .catch((error) => {
    console.error('Database startup failed:', error.message);
    process.exit(1);
  });

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection:', reason);
});
