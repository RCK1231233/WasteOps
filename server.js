require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const db = require('./db/connection');

const app = express();
app.use(cors());
app.use(express.json());

app.use('/api/auth', require('./routes/auth'));
app.use('/api/bins', require('./routes/bins'));
app.use('/api/trucks', require('./routes/trucks'));
app.use('/api/drivers', require('./routes/drivers'));
app.use('/api/tasks', require('./routes/tasks'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/schedules', require('./routes/schedules'));
app.use('/api/stats', require('./routes/stats'));
app.use('/api/hardware', require('./routes/hardware'));

app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (req, res) => res.json({ ok: true, time: new Date().toISOString() }));

const PORT = process.env.PORT || 4000;

db.init().then(() => {
  app.listen(PORT, () => console.log(`WasteOps server running on http://localhost:${PORT}`));
}).catch(err => {
  console.error('Could not start database:', err);
  process.exit(1);
});
