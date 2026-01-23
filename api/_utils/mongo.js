const { MongoClient } = require('mongodb');
const { attachDatabasePool } = require('@vercel/functions');

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || 'db_comissao';

if (!uri) {
  throw new Error('MONGODB_URI não definida.');
}

let clientPromise = null;

async function getClient() {
  if (!clientPromise) {
    const client = new MongoClient(uri, { maxPoolSize: 5 });
    attachDatabasePool(client);
    clientPromise = client.connect();
  }
  return clientPromise;
}

async function getDb() {
  const client = await getClient();
  return client.db(dbName);
}

async function getCollection(name) {
  const db = await getDb();
  return db.collection(name);
}

module.exports = { getDb, getCollection };
