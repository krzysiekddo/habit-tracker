import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Te klucze nie są tajne — dane chronią reguły Firestore (firestore.rules).
const firebaseConfig = {
  apiKey: "AIzaSyDZUAVF1vlF4CmBKioBG9he9lGg6Rvo7Ko",
  authDomain: "nawyki-93d76.firebaseapp.com",
  projectId: "nawyki-93d76",
  storageBucket: "nawyki-93d76.firebasestorage.app",
  messagingSenderId: "253322286392",
  appId: "1:253322286392:web:13ee63e66e9ab9f658ddcd",
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
// Pamięć lokalna: aplikacja działa też bez internetu i dosyła zmiany później.
export const db = initializeFirestore(app, {
  ignoreUndefinedProperties: true,
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});
export const googleProvider = new GoogleAuthProvider();
