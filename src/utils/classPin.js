import { collection, doc, getDocs, query, updateDoc, where } from 'firebase/firestore'

export function makeClassPin() {
  return String(Math.floor(100000 + Math.random() * 900000))
}

function pinQuery(db, pin) {
  return query(collection(db, 'classes'), where('pin', '==', pin))
}

export async function pinInUse(db, pin, exceptClassId = null) {
  const snapshot = await getDocs(pinQuery(db, pin))
  return snapshot.docs.some((d) => d.id !== exceptClassId)
}

// Pick a PIN that is not used by another class right now. Firestore rules
// cannot enforce uniqueness across documents, so callers verify again after
// writing and retry if another teacher claimed the same PIN at the same time.
export async function findFreeClassPin(db) {
  for (let i = 0; i < 8; i++) {
    const pin = makeClassPin()
    if (!(await pinInUse(db, pin))) return pin
  }
  throw new Error('pin-generation-failed')
}

export async function rotateClassPin(db, classId) {
  for (let i = 0; i < 8; i++) {
    const pin = await findFreeClassPin(db)
    await updateDoc(doc(db, 'classes', classId), { pin })
    if (!(await pinInUse(db, pin, classId))) return pin
  }
  throw new Error('pin-generation-failed')
}
