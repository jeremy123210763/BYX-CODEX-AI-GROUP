import admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import * as fs from 'fs';

const firebaseConfig = JSON.parse(fs.readFileSync('./firebase-applet-config.json', 'utf8'));

if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.applicationDefault(),
        projectId: firebaseConfig.projectId
    });
}
const db = getFirestore(admin.app(), "ai-studio-b9fee81c-a30b-4a8a-bf0b-7db85ccee876");

console.log("Checking firestore...");
db.collection('users').limit(1).get()
  .then(() => console.log('Success!'))
  .catch(e => console.error('Error fetching from firestore:', e));
