const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path');
// Add these imports
require('dotenv').config();
const nodemailer = require('nodemailer');

const Database = require('better-sqlite3');
const { drizzle } = require('drizzle-orm/better-sqlite3');
const { text, integer, sqliteTable } = require('drizzle-orm/sqlite-core');
const { sql } = require('drizzle-orm');

// --- Database Setup ---
const sqlite = new Database('email_templates.db');
const db = drizzle(sqlite);

// Define Schemaa
const templates = sqliteTable('templates', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  content_json: text('content_json').notNull(), // Stores Tiptap JSON for editing
  content_html: text('content_html').notNull(), // Stores HTML for sending
  created_at: text('created_at').default(sql`(CURRENT_TIMESTAMP)`),
});

// Initialize DB Table (Simple migration for demo)
sqlite.exec(`
  CREATE TABLE IF NOT EXISTS templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    content_json TEXT NOT NULL,
    content_html TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )
`);

// --- Express Setup ---
const app = express();
const PORT = 3000;

// Configure Nodemailer Transporter
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: process.env.SMTP_PORT,
  secure: process.env.SMTP_SECURE === 'true', // true for 465, false for other ports
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

app.use(cors());
app.use(bodyParser.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// --- API Routes ---

// 1. Get All Templates
app.get('/api/templates', (req, res) => {
  try {
    const allTemplates = db.select().from(templates).all();
    res.json(allTemplates);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Get Single Template
app.get('/api/templates/:id', (req, res) => {
  try {
    const result = db.select().from(templates).where(sql`id = ${req.params.id}`).get();
    if (!result) return res.status(404).json({ error: 'Template not found' });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. Create Template
app.post('/api/templates', (req, res) => {
  const { name, content_json, content_html } = req.body;
  try {
    const result = db.insert(templates).values({
      name,
      content_json: JSON.stringify(content_json),
      content_html
    }).returning().get();
    res.status(201).json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4. Update Template
app.put('/api/templates/:id', (req, res) => {
  const { name, content_json, content_html } = req.body;
  try {
    const result = db.update(templates)
      .set({ 
        name, 
        content_json: JSON.stringify(content_json), 
        content_html 
      })
      .where(sql`id = ${req.params.id}`)
      .returning()
      .get();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 5. Delete Template
// 6. Real Send Email
app.post('/api/send', async (req, res) => {
  const { email, subject, html } = req.body;
  
  console.log('--- SENDING EMAIL ---');
  console.log('To:', email);

  try {
    const info = await transporter.sendMail({
      from: process.env.SMTP_FROM || '"Email Builder" <no-reply@example.com>', // sender address
      to: email,
      subject: subject,
      html: html, 
    });

    console.log("Message sent: %s", info.messageId);
    res.json({ success: true, message: 'Email sent successfully!', messageId: info.messageId });
  } catch (error) {
    console.error("Error sending email:", error);
    res.status(500).json({ success: false, error: 'Failed to send email' });
  }
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});