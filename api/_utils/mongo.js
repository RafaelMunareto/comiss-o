import { MongoClient } from 'mongodb';

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || 'db_comissao';

if (!uri) {
  throw new Error('MONGODB_URI não definida.');
}

let clientPromise = null;

async function getClient() {
  if (!clientPromise) {
    const client = new MongoClient(uri, { maxPoolSize: 5 });
    clientPromise = client.connect();
  }
  return clientPromise;
}

export async function getCollection(name) {
  const client = await getClient();
  const db = client.db(dbName);
  return db.collection(name);
}
 