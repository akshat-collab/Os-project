const { Client } = require('pg');

async function createDatabase() {
  // Connect to default postgres database
  const client = new Client({
    host: 'localhost',
    port: 5432,
    database: 'postgres',
    user: 'postgres',
    password: 'your psql pass'
  });

  try {
    await client.connect();
    console.log('Connected to PostgreSQL');

    // Check if database exists
    const result = await client.query(
      "SELECT 1 FROM pg_database WHERE datname = 'file_system_db'"
    );

    if (result.rows.length === 0) {
      // Create database
      await client.query('CREATE DATABASE file_system_db');
      console.log('✅ Database "file_system_db" created successfully!');
    } else {
      console.log('✓ Database "file_system_db" already exists');
    }
  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await client.end();
  }
}

createDatabase();
