import { useState, useEffect } from 'react'
import { db } from '../firebase'
import {
  collection,
  query,
  where,
  onSnapshot,
  doc,
  updateDoc,
} from 'firebase/firestore'
import { useToast, useConfirm } from './FeedbackProvider'

export default function GroupManager({ classId, groups, onChanged }) {
  const toast = useToast()
  const confirm = useConfirm()
  const [students, setStudents] = useState([])
  const [newGroupName, setNewGroupName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [assigningId, setAssigningId] = useState(null)

  useEffect(() => {
    const q = query(collection(db, 'users'), where('classId', '==', classId))
    const unsub = onSnapshot(
      q,
      (snap) => {
        setStudents(
          snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .filter((u) => u.role === 'student')
        )
      },
      (err) => setError(err?.message || 'Could not load students.')
    )
    return () => unsub()
  }, [classId])

  const groupList = Object.entries(groups || {})

  const writeGroups = async (next) => {
    await updateDoc(doc(db, 'classes', classId), { groups: next })
    onChanged?.()
  }

  const addGroup = async (e) => {
    e.preventDefault()
    if (busy) return
    const name = newGroupName.trim()
    if (!name) return
    if (groupList.some(([, n]) => n.toLowerCase() === name.toLowerCase())) {
      setError('A group with that name already exists.')
      return
    }
    const id = `g_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
    setError('')
    setBusy(true)
    try {
      await writeGroups({ ...(groups || {}), [id]: name })
      setNewGroupName('')
      toast('Group created', 'success')
    } catch (err) {
      setError(err?.message || 'Could not create the group.')
    } finally {
      setBusy(false)
    }
  }

  const renameGroup = async (id) => {
    if (busy) return
    const name = await confirm({
      title: 'Rename group',
      message: `This group is currently called "${groups[id]}".`,
      confirmLabel: 'Rename',
      danger: false,
      input: {
        label: 'New group name',
        value: groups[id],
        placeholder: 'Group A',
        maxLength: 60,
      },
    })
    if (!name) return
    const trimmed = name.trim()
    if (!trimmed || trimmed === groups[id]) return
    if (groupList.some(([gid, n]) => gid !== id && n.toLowerCase() === trimmed.toLowerCase())) {
      setError('A group with that name already exists.')
      return
    }
    setError('')
    setBusy(true)
    try {
      await writeGroups({ ...groups, [id]: trimmed })
      toast('Group renamed', 'success')
    } catch (err) {
      setError(err?.message || 'Could not rename the group.')
    } finally {
      setBusy(false)
    }
  }

  const deleteGroup = async (id) => {
    if (busy) return
    const ok = await confirm({
      title: `Delete group "${groups[id]}"?`,
      message: 'Students in this group will become unassigned.',
      confirmLabel: 'Delete group',
    })
    if (!ok) return
    const next = { ...groups }
    delete next[id]
    setError('')
    setBusy(true)
    try {
      await writeGroups(next)
      const members = students.filter((s) => s.groupId === id)
      const results = await Promise.allSettled(
        members.map((s) => updateDoc(doc(db, 'users', s.id), { groupId: null }))
      )
      const failed = results.filter((r) => r.status === 'rejected').length
      if (failed > 0) {
        toast(
          `Group deleted, but ${failed} student${failed === 1 ? '' : 's'} could not be moved to Unassigned.`,
          'error',
          6000
        )
      } else {
        toast('Group deleted', 'success')
      }
    } catch (err) {
      setError(err?.message || 'Could not delete the group.')
    } finally {
      setBusy(false)
    }
  }

  const assign = async (student, groupId) => {
    if (assigningId) return
    setError('')
    setAssigningId(student.id)
    try {
      await updateDoc(doc(db, 'users', student.id), { groupId: groupId || null })
    } catch (err) {
      setError(err?.message || 'Could not move that student.')
    } finally {
      setAssigningId(null)
    }
  }

  const membersOf = (groupId) =>
    students.filter((s) => (s.groupId || null) === (groupId || null))

  const selectFor = (student) => (
    <select
      className="group-select"
      value={student.groupId || ''}
      disabled={assigningId === student.id}
      onChange={(e) => assign(student, e.target.value)}
      aria-label={`Group for ${student.username || student.email}`}
    >
      <option value="">Unassigned</option>
      {groupList.map(([gid, gname]) => (
        <option key={gid} value={gid}>
          {gname}
        </option>
      ))}
    </select>
  )

  return (
    <div>
      {error && <div className="note error" role="alert">{error}</div>}

      <div className="card">
        <div className="card-head">
          <div>
            <div className="card-title">Groups</div>
            <div className="card-sub">
              Split your class and target work at one or several groups.
            </div>
          </div>
        </div>

        <form onSubmit={addGroup} className="group-add-form">
          <input
            className="input"
            type="text"
            placeholder="New group name, e.g. Group A"
            value={newGroupName}
            onChange={(e) => setNewGroupName(e.target.value)}
            aria-label="New group name"
            disabled={busy}
          />
          <button type="submit" className="btn btn-primary btn-inline" disabled={busy}>
            {busy ? 'Working...' : 'Add group'}
          </button>
        </form>

        {groupList.length === 0 && (
          <div className="empty">
            No groups yet. Create one above to start splitting the class.
          </div>
        )}

        {groupList.map(([id, name]) => (
          <div key={id} className="group-block">
            <div className="group-header">
              <span className="group-name">{name}</span>
              <span className="group-count">
                {membersOf(id).length}{' '}
                {membersOf(id).length === 1 ? 'student' : 'students'}
              </span>
              <div className="group-actions">
                <button
                  className="btn btn-grade btn-sm"
                  onClick={() => renameGroup(id)}
                  disabled={busy}
                >
                  Rename
                </button>
                <button
                  className="btn btn-danger btn-sm"
                  onClick={() => deleteGroup(id)}
                  disabled={busy}
                >
                  Delete
                </button>
              </div>
            </div>

            {membersOf(id).length === 0 && (
              <div className="group-empty">No students in this group</div>
            )}

            {membersOf(id).map((s) => (
              <div key={s.id} className="group-member">
                <span className="group-member-name">{s.username || s.email}</span>
                {selectFor(s)}
              </div>
            ))}
          </div>
        ))}

        {students.length > 0 && (
          <div className="group-block">
            <div className="group-header">
              <span className="group-name">Unassigned students</span>
              <span className="group-count">{membersOf(null).length}</span>
            </div>
            {membersOf(null).length === 0 && (
              <div className="group-empty">Every student is in a group</div>
            )}
            {membersOf(null).map((s) => (
              <div key={s.id} className="group-member">
                <span className="group-member-name">{s.username || s.email}</span>
                {selectFor(s)}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
