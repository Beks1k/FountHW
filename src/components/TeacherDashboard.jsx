import { useState, useEffect, useMemo, lazy, Suspense } from 'react'
import { db } from '../firebase'
import {
  collection,
  query,
  where,
  onSnapshot,
  addDoc,
  doc,
  updateDoc,
  deleteDoc,
  getDocs,
} from 'firebase/firestore'
import SystemBanner from './SystemBanner'
import GroupManager from './GroupManager'
import GroupTargetPicker from './GroupTargetPicker'
import Profile from './Profile'
import Modal from './Modal'
import { copyToClipboard } from '../utils/clipboard'
import { rotateClassPin } from '../utils/classPin'
import { useToast, useConfirm } from './FeedbackProvider'
import AppShell from './AppShell'
import { ADMIN_EMAIL } from '../config'
import MaintenanceCard from './MaintenanceCard'

const AdminPanel = lazy(() => import('./AdminPanel'))

const todayStr = () => new Date().toLocaleDateString('en-CA')
const isGradedHw = (hw) => hw?.graded !== false
const pct = (grade, max) =>
  grade == null || !max ? null : Math.round((grade / max) * 1000) / 10

export default function TeacherDashboard({ userData }) {
  const [tab, setTab] = useState('homework')
  const [homework, setHomework] = useState([])
  const [announcements, setAnnouncements] = useState([])
  const [submissions, setSubmissions] = useState([])
  const [students, setStudents] = useState([])
  const [classInfo, setClassInfo] = useState({ name: '', groups: {}, pin: '' })
  const [error, setError] = useState('')

  const [showHwForm, setShowHwForm] = useState(false)
  const [editingHwId, setEditingHwId] = useState(null)
  const [hwTitle, setHwTitle] = useState('')
  const [hwDesc, setHwDesc] = useState('')
  const [hwDue, setHwDue] = useState('')
  const [hwMaxGrade, setHwMaxGrade] = useState(100)
  const [hwGraded, setHwGraded] = useState(true)
  const [hwGroups, setHwGroups] = useState([])

  const [showAnnForm, setShowAnnForm] = useState(false)
  const [editingAnnId, setEditingAnnId] = useState(null)
  const [annTitle, setAnnTitle] = useState('')
  const [annMsg, setAnnMsg] = useState('')
  const [annGroups, setAnnGroups] = useState([])

  const [grades, setGrades] = useState({})
  const [gradingId, setGradingId] = useState(null)
  const [hwSearch, setHwSearch] = useState('')
  const [hwFilter, setHwFilter] = useState('all')
  const [studentSearch, setStudentSearch] = useState('')

  const isAdmin = userData.email === ADMIN_EMAIL
  const toast = useToast()
  const confirm = useConfirm()

  useEffect(() => {
    if (!userData.classId) return
    const unsubs = []
    const onError = () => setError('Some class data could not be loaded. Check your connection.')

    unsubs.push(
      onSnapshot(
        doc(db, 'classes', userData.classId),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data()
            setClassInfo({
              name: d.name || '',
              groups: d.groups || {},
              pin: d.pin || '',
            })
          }
        },
        onError
      )
    )

    unsubs.push(
      onSnapshot(
        query(collection(db, 'homework'), where('classId', '==', userData.classId)),
        (snap) => {
          setHomework(
            snap.docs
              .map((d) => ({ id: d.id, ...d.data() }))
              .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
          )
        },
        onError
      )
    )

    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'announcements'),
          where('classId', '==', userData.classId)
        ),
        (snap) => {
          setAnnouncements(
            snap.docs
              .map((d) => ({ id: d.id, ...d.data() }))
              .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
          )
        },
        onError
      )
    )

    unsubs.push(
      onSnapshot(
        query(collection(db, 'submissions'), where('classId', '==', userData.classId)),
        (snap) => {
          setSubmissions(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
        },
        onError
      )
    )

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users'), where('classId', '==', userData.classId)),
        (snap) => {
          setStudents(
            snap.docs
              .map((d) => ({ id: d.id, ...d.data() }))
              .filter((u) => u.role === 'student')
          )
        },
        onError
      )
    )

    return () => unsubs.forEach((unsub) => unsub())
  }, [userData.classId])

  const classPin = classInfo.pin || userData.classPin || ''

  const resetHwForm = () => {
    setHwTitle('')
    setHwDesc('')
    setHwDue('')
    setHwMaxGrade(100)
    setHwGraded(true)
    setHwGroups([])
    setEditingHwId(null)
  }

  const openCreateHw = () => {
    resetHwForm()
    setShowHwForm(true)
  }

  const openEditHw = (hw) => {
    setEditingHwId(hw.id)
    setHwTitle(hw.title || '')
    setHwDesc(hw.description || '')
    setHwDue(hw.dueDate || '')
    setHwGraded(isGradedHw(hw))
    setHwMaxGrade(hw.maxGrade ?? 100)
    setHwGroups(Array.isArray(hw.groupIds) ? hw.groupIds.filter((g) => g !== '*') : [])
    setShowHwForm(true)
  }

  const submitHomework = async (e) => {
    e.preventDefault()
    const title = hwTitle.trim()
    const description = hwDesc.trim()
    if (!title || !description) {
      toast('Add a title and the homework text.', 'error')
      return
    }
    if (hwGraded && (!Number.isFinite(Number(hwMaxGrade)) || Number(hwMaxGrade) < 1)) {
      toast('Maximum points must be a number of at least 1.', 'error')
      return
    }

    const payload = {
      classId: userData.classId,
      title,
      description,
      dueDate: hwDue,
      graded: hwGraded,
      maxGrade: hwGraded ? Number(hwMaxGrade) : null,
      groupIds: hwGroups.length ? hwGroups : ['*'],
    }

    try {
      if (editingHwId) {
        await updateDoc(doc(db, 'homework', editingHwId), payload)
        toast('Homework updated', 'success')
      } else {
        await addDoc(collection(db, 'homework'), {
          ...payload,
          createdAt: new Date().toISOString(),
        })
        toast('Homework posted', 'success')
      }
    } catch (err) {
      toast('Could not save the homework. Try again.', 'error')
      return
    }
    resetHwForm()
    setShowHwForm(false)
  }

  const deleteHomework = async (hw) => {
    const ok = await confirm({
      title: 'Delete this homework?',
      message: 'The homework and every submission for it will be removed.',
      confirmLabel: 'Delete',
    })
    if (!ok) return
    try {
      const subsSnapshot = await getDocs(
        query(collection(db, 'submissions'), where('homeworkId', '==', hw.id))
      )
      const results = await Promise.allSettled(
        subsSnapshot.docs.map((d) => deleteDoc(d.ref))
      )
      const failed = results.filter((r) => r.status === 'rejected').length
      await deleteDoc(doc(db, 'homework', hw.id))
      if (failed > 0) {
        toast(
          `Homework deleted, but ${failed} submission${failed === 1 ? '' : 's'} could not be removed.`,
          'error',
          6000
        )
      } else {
        toast('Homework deleted', 'success')
      }
    } catch (err) {
      toast('Could not delete the homework. Try again.', 'error')
    }
  }

  const resetAnnForm = () => {
    setAnnTitle('')
    setAnnMsg('')
    setAnnGroups([])
    setEditingAnnId(null)
  }

  const openCreateAnn = () => {
    resetAnnForm()
    setShowAnnForm(true)
  }

  const openEditAnn = (ann) => {
    setEditingAnnId(ann.id)
    setAnnTitle(ann.title || '')
    setAnnMsg(ann.message || '')
    setAnnGroups(Array.isArray(ann.groupIds) ? ann.groupIds.filter((g) => g !== '*') : [])
    setShowAnnForm(true)
  }

  const submitAnnouncement = async (e) => {
    e.preventDefault()
    const title = annTitle.trim()
    const message = annMsg.trim()
    if (!title || !message) {
      toast('Add a title and a message.', 'error')
      return
    }
    const payload = {
      classId: userData.classId,
      title,
      message,
      groupIds: annGroups.length ? annGroups : ['*'],
    }
    try {
      if (editingAnnId) {
        await updateDoc(doc(db, 'announcements', editingAnnId), payload)
        toast('Announcement updated', 'success')
      } else {
        await addDoc(collection(db, 'announcements'), {
          ...payload,
          createdAt: new Date().toISOString(),
        })
        toast('Announcement posted', 'success')
      }
    } catch (err) {
      toast('Could not save the announcement. Try again.', 'error')
      return
    }
    resetAnnForm()
    setShowAnnForm(false)
  }

  const deleteAnnouncement = async (ann) => {
    const ok = await confirm({
      title: 'Delete this announcement?',
      message: 'Students will no longer see it.',
      confirmLabel: 'Delete',
    })
    if (!ok) return
    try {
      await deleteDoc(doc(db, 'announcements', ann.id))
      toast('Announcement deleted', 'success')
    } catch (err) {
      toast('Could not delete the announcement. Try again.', 'error')
    }
  }

  const gradeSubmission = async (subId, maxGrade) => {
    if (gradingId) return
    const raw = grades[subId]
    const num = parseInt(raw, 10)
    if (Number.isNaN(num) || num < 0 || num > maxGrade) {
      toast(`Enter a grade between 0 and ${maxGrade}.`, 'error')
      return
    }
    setGradingId(subId)
    try {
      await updateDoc(doc(db, 'submissions', subId), {
        grade: num,
        status: 'graded',
      })
      setGrades((prev) => {
        const next = { ...prev }
        delete next[subId]
        return next
      })
      toast('Grade saved', 'success')
    } catch (err) {
      toast('Could not save the grade. Try again.', 'error')
    } finally {
      setGradingId(null)
    }
  }

  const renameClass = async () => {
    const name = await confirm({
      title: 'Rename class',
      message: 'Students will see the new name on their screens.',
      confirmLabel: 'Save',
      danger: false,
      input: {
        label: 'Class name',
        value: classInfo.name,
        placeholder: 'e.g. English Level 5',
        maxLength: 80,
      },
    })
    if (!name || name === classInfo.name) return
    try {
      await updateDoc(doc(db, 'classes', userData.classId), { name })
      toast('Class renamed', 'success')
    } catch (err) {
      toast('Could not rename the class. Try again.', 'error')
    }
  }

  const rotatePin = async () => {
    const ok = await confirm({
      title: 'Create a new class PIN?',
      message:
        'The current PIN stops working for new students. Students who already joined stay in the class.',
      confirmLabel: 'New PIN',
    })
    if (!ok) return
    try {
      await rotateClassPin(db, userData.classId)
      toast('New class PIN created', 'success')
    } catch (err) {
      toast('Could not create a new PIN. Try again.', 'error')
    }
  }

  const copyInvite = async () => {
    const message = `Join my class "${classInfo.name || 'FountHW'}" on FountHW. Class PIN: ${classPin}`
    const ok = await copyToClipboard(message)
    toast(
      ok
        ? 'Invite copied'
        : 'Could not copy automatically. Copy the PIN by hand.',
      ok ? 'success' : 'error',
      ok ? 3000 : 6000
    )
  }

  const getSubmissionsForHw = (hwId) =>
    submissions.filter((s) => s.homeworkId === hwId)

  const targetLabel = (groupIds) => {
    const ids = groupIds || []
    if (ids.length === 0 || ids.includes('*')) return 'Everyone'
    return ids.map((id) => classInfo.groups[id] || 'Unknown group').join(', ')
  }

  const toGrade = submissions.filter((s) => {
    if (s.status !== 'done') return false
    const hw = homework.find((h) => h.id === s.homeworkId)
    return isGradedHw(hw)
  }).length

  const classAverage = useMemo(() => {
    const graded = submissions.filter((s) => s.status === 'graded' && s.grade != null)
    if (graded.length === 0) return null
    const sum = graded.reduce((acc, s) => {
      const hw = homework.find((h) => h.id === s.homeworkId)
      return acc + (((s.grade / (hw?.maxGrade || 100)) * 100) || 0)
    }, 0)
    return Math.round((sum / graded.length) * 10) / 10
  }, [submissions, homework])

  const filteredHomework = useMemo(() => {
    const term = hwSearch.trim().toLowerCase()
    const today = todayStr()
    return homework.filter((hw) => {
      if (
        term &&
        !(hw.title || '').toLowerCase().includes(term) &&
        !(hw.description || '').toLowerCase().includes(term)
      ) {
        return false
      }
      if (hwFilter === 'active') return !hw.dueDate || hw.dueDate >= today
      if (hwFilter === 'overdue') return !!hw.dueDate && hw.dueDate < today
      return true
    })
  }, [homework, hwSearch, hwFilter])

  const studentSummaries = useMemo(() => {
    const term = studentSearch.trim().toLowerCase()
    return students
      .filter(
        (s) =>
          !term ||
          (s.username || '').toLowerCase().includes(term) ||
          (s.email || '').toLowerCase().includes(term)
      )
      .map((s) => {
        const subs = submissions.filter((x) => x.studentId === s.id)
        const graded = subs.filter((x) => x.status === 'graded' && x.grade != null)
        const average =
          graded.length === 0
            ? null
            : Math.round(
                (graded.reduce((acc, x) => {
                  const hw = homework.find((h) => h.id === x.homeworkId)
                  return acc + ((x.grade / (hw?.maxGrade || 100)) * 100 || 0)
                }, 0) /
                  graded.length) *
                  10
              ) / 10
        const last = subs
          .map((x) => x.submittedAt)
          .filter(Boolean)
          .sort()
          .pop()
        return { ...s, done: subs.length, graded: graded.length, average, last }
      })
      .sort((a, b) =>
        (a.username || a.email || '').localeCompare(b.username || b.email || '')
      )
  }, [students, submissions, homework, studentSearch])

  const unassignedCount = students.filter((s) => !s.groupId).length

  const nav = [
    {
      label: 'Manage',
      items: [
        { id: 'homework', label: 'Homework' },
        { id: 'announcements', label: 'Announcements' },
        { id: 'students', label: 'Students' },
        { id: 'groups', label: 'Groups' },
      ],
    },
    ...(isAdmin
      ? [{ label: 'Account', items: [{ id: 'admin', label: 'Admin' }] }]
      : []),
    { label: 'You', items: [{ id: 'profile', label: 'Profile' }] },
  ]

  const actions = useMemo(() => {
    if (tab === 'homework') {
      return (
        <button className="btn btn-primary" onClick={openCreateHw}>
          + New homework
        </button>
      )
    }
    if (tab === 'announcements') {
      return (
        <button className="btn btn-primary" onClick={openCreateAnn}>
          + New announcement
        </button>
      )
    }
    return null
  }, [tab])

  return (
    <AppShell
      userData={userData}
      nav={nav}
      active={tab}
      onNavigate={setTab}
      title={classInfo.name || 'Class'}
      subtitle={
        tab === 'homework'
          ? `${students.length} student${students.length === 1 ? '' : 's'} · ${Object.keys(classInfo.groups).length} group${
              Object.keys(classInfo.groups).length === 1 ? '' : 's'
            }`
          : tab === 'announcements'
          ? 'Messages for your class'
          : tab === 'students'
          ? 'Progress for every student'
          : tab === 'groups'
          ? 'Split your class and target your work'
          : 'Administrator tools'
      }
      actions={actions}
    >
      <SystemBanner />

      {error && (
        <div className="note error" role="alert" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      {tab === 'homework' && (
        <>
          {classPin && (
            <div className="pinbox" style={{ marginBottom: 18 }}>
              <div className="stat-label" style={{ marginBottom: 5 }}>
                Class PIN — share with students
              </div>
              <div className="pin">{classPin}</div>
              <div className="hstack" style={{ justifyContent: 'center', marginTop: 14 }}>
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={async () => {
                    const ok = await copyToClipboard(classPin)
                    toast(
                      ok
                        ? 'Class PIN copied'
                        : 'Could not copy automatically. Select the PIN and copy it by hand.',
                      ok ? 'success' : 'error',
                      ok ? 3000 : 6000
                    )
                  }}
                >
                  Copy PIN
                </button>
                <button className="btn btn-ghost btn-sm" onClick={copyInvite}>
                  Copy invite
                </button>
                <button className="btn btn-ghost btn-sm" onClick={renameClass}>
                  Rename class
                </button>
                <button className="btn btn-ghost btn-sm" onClick={rotatePin}>
                  New PIN
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-4" style={{ marginBottom: 18 }}>
            <div className="stat">
              <div className="stat-label">Homework</div>
              <div className="stat-value">{homework.length}</div>
              <div className="stat-note">posted</div>
            </div>
            <div className="stat amber">
              <div className="stat-label">To grade</div>
              <div className="stat-value">{toGrade}</div>
              <div className="stat-note">waiting</div>
            </div>
            <div className="stat">
              <div className="stat-label">Students</div>
              <div className="stat-value">{students.length}</div>
              <div className="stat-note">
                {unassignedCount} unassigned
              </div>
            </div>
            <div className="stat green">
              <div className="stat-label">Class average</div>
              <div className="stat-value">
                {classAverage != null ? classAverage : '—'}
              </div>
              <div className="stat-note">percent</div>
            </div>
          </div>

          {homework.length > 0 && (
            <div className="toolbar">
              <div className="search-field">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-3.5-3.5" />
                </svg>
                <input
                  className="input"
                  type="search"
                  placeholder="Search homework..."
                  value={hwSearch}
                  onChange={(e) => setHwSearch(e.target.value)}
                  aria-label="Search homework"
                />
              </div>
              <div className="chips-row">
                {[
                  ['all', 'All'],
                  ['active', 'Active'],
                  ['overdue', 'Overdue'],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={`review-filter ${hwFilter === id ? 'active' : ''}`}
                    onClick={() => setHwFilter(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {homework.length === 0 && (
            <div className="card">
              <div className="empty">
                No homework yet. Post the first assignment to get started.
              </div>
            </div>
          )}

          {homework.length > 0 && filteredHomework.length === 0 && (
            <div className="card">
              <div className="empty">No homework matches that search.</div>
            </div>
          )}

          {filteredHomework.map((hw) => {
            const subs = getSubmissionsForHw(hw.id)
            const gradedCount = subs.filter((s) => s.status === 'graded').length
            const waiting = hw.graded !== false ? subs.filter((s) => s.status === 'done').length : 0
            const overdue = hw.dueDate && hw.dueDate < todayStr()
            return (
              <div key={hw.id} className="card" style={{ marginBottom: 14 }}>
                <div className="card-head">
                  <div style={{ minWidth: 0 }}>
                    <div className="card-title">{hw.title}</div>
                    <div className="card-sub">
                      Due {hw.dueDate || '—'} ·{' '}
                      {isGradedHw(hw) ? `${hw.maxGrade || 100} points` : 'Not graded'}
                    </div>
                  </div>
                  <div className="hstack">
                    {overdue && <span className="chip red dot">Overdue</span>}
                    <span className="chip accent">{targetLabel(hw.groupIds)}</span>
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => openEditHw(hw)}
                    >
                      Edit
                    </button>
                    <button
                      className="btn btn-danger btn-sm"
                      onClick={() => deleteHomework(hw)}
                    >
                      Delete
                    </button>
                  </div>
                </div>

                <p
                  style={{
                    color: 'var(--text-muted)',
                    fontSize: '0.9rem',
                    marginBottom: 14,
                    lineHeight: 1.55,
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {hw.description}
                </p>

                <div className="row-badges" style={{ marginBottom: 12 }}>
                  <span className="chip">{subs.length} submitted</span>
                  <span className="chip green dot">{gradedCount} graded</span>
                  {waiting > 0 && <span className="chip amber dot">{waiting} to grade</span>}
                </div>

                {subs.length === 0 ? (
                  <div className="empty" style={{ padding: 16 }}>
                    No submissions yet
                  </div>
                ) : (
                  <div className="list">
                    {subs.map((sub) => (
                      <div key={sub.id} className="row">
                        <div className="row-main">
                          <div className="row-title">{sub.studentName}</div>
                          <div className="row-meta">
                            {sub.status === 'graded'
                              ? `Graded ${sub.grade} / ${hw.maxGrade || 100}`
                              : sub.status === 'done'
                              ? isGradedHw(hw)
                                ? 'Submitted, waiting for a grade'
                                : 'Marked as done'
                              : 'Pending'}
                          </div>
                        </div>
                        <div className="row-actions">
                          {!isGradedHw(hw) ? (
                            <span className="chip green dot">Done</span>
                          ) : sub.status === 'graded' ? (
                            <span className="chip green dot">
                              {sub.grade}/{hw.maxGrade || 100}
                            </span>
                          ) : (
                            <>
                              <input
                                className="input"
                                style={{ width: 96 }}
                                type="number"
                                min="0"
                                max={hw.maxGrade || 100}
                                placeholder={`/${hw.maxGrade || 100}`}
                                aria-label={`Grade for ${sub.studentName}`}
                                value={grades[sub.id] || ''}
                                onChange={(e) =>
                                  setGrades({ ...grades, [sub.id]: e.target.value })
                                }
                              />
                              <button
                                className="btn btn-ghost btn-sm"
                                onClick={() => gradeSubmission(sub.id, hw.maxGrade || 100)}
                                disabled={gradingId === sub.id}
                              >
                                Save
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </>
      )}

      {tab === 'announcements' && (
        <div className="card">
          <div className="card-head">
            <div>
              <div className="card-title">Announcements</div>
              <div className="card-sub">Targeted messages for your class</div>
            </div>
          </div>

          {announcements.length === 0 ? (
            <div className="empty">No announcements yet</div>
          ) : (
            <div className="list">
              {announcements.map((ann) => (
                <div key={ann.id} className="row">
                  <div className="row-main">
                    <div className="row-title">{ann.title}</div>
                    <div className="row-meta" style={{ whiteSpace: 'pre-wrap' }}>{ann.message}</div>
                    <div className="row-badges">
                      <span className="chip accent">{targetLabel(ann.groupIds)}</span>
                      <span className="chip">
                        {ann.createdAt ? new Date(ann.createdAt).toLocaleDateString() : '—'}
                      </span>
                    </div>
                  </div>
                  <div className="row-actions">
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => openEditAnn(ann)}
                    >
                      Edit
                    </button>
                    <button
                      className="btn btn-danger btn-sm"
                      onClick={() => deleteAnnouncement(ann)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'students' && (
        <div className="card">
          <div className="card-head">
            <div>
              <div className="card-title">Students</div>
              <div className="card-sub">
                {students.length} total · {unassignedCount} without a group
              </div>
            </div>
            <div className="chip">{toGrade} to grade</div>
          </div>

          <div className="search-field" style={{ marginBottom: 12 }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <input
              className="input"
              type="search"
              placeholder="Search students..."
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              aria-label="Search students"
            />
          </div>

          {students.length === 0 ? (
            <div className="empty">No students have joined yet.</div>
          ) : studentSummaries.length === 0 ? (
            <div className="empty">No students match that search.</div>
          ) : (
            <div className="list">
              {studentSummaries.map((s) => (
                <div key={s.id} className="row">
                  <div className="row-main">
                    <div className="row-title">{s.username || s.email}</div>
                    <div className="row-meta">
                      {s.groupId
                        ? classInfo.groups[s.groupId] || 'Unknown group'
                        : 'Unassigned'}{' '}
                      · {s.done} done · {s.graded} graded
                      {s.last
                        ? ` · last ${new Date(s.last).toLocaleDateString()}`
                        : ' · no submissions'}
                    </div>
                  </div>
                  <div className="row-actions">
                    {!s.groupId && <span className="chip amber">No group</span>}
                    <span className={s.average != null ? 'chip green dot' : 'chip'}>
                      {s.average != null ? `${s.average}%` : '—'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'groups' && (
        <GroupManager
          classId={userData.classId}
          groups={classInfo.groups}
          onChanged={() => {}}
        />
      )}

      {tab === 'admin' && isAdmin && (
        <>
          <MaintenanceCard userData={userData} />
          <Suspense fallback={<div className="card"><div className="empty">Loading admin tools...</div></div>}>
            <AdminPanel userData={userData} />
          </Suspense>
        </>
      )}

      {tab === 'profile' && (
        <Profile
          userData={userData}
          className={classInfo.name}
          classPin={classPin}
        />
      )}

      {showHwForm && (
        <Modal
          title={editingHwId ? 'Edit homework' : 'New homework'}
          onClose={() => {
            setShowHwForm(false)
            resetHwForm()
          }}
        >
          <form onSubmit={submitHomework}>
            <div className="field">
              <label htmlFor="hw-title">Theme of the lesson</label>
              <input
                id="hw-title"
                className="input"
                value={hwTitle}
                onChange={(e) => setHwTitle(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="hw-desc">Homework</label>
              <textarea
                id="hw-desc"
                className="input"
                rows={4}
                value={hwDesc}
                onChange={(e) => setHwDesc(e.target.value)}
                required
              />
            </div>
            <div className="grid grid-2">
              <div className="field">
                <label htmlFor="hw-due">Due date</label>
                <input
                  id="hw-due"
                  className="input"
                  type="date"
                  value={hwDue}
                  onChange={(e) => setHwDue(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="hw-max">Maximum points</label>
                <input
                  id="hw-max"
                  className="input"
                  type="number"
                  min="1"
                  value={hwGraded ? hwMaxGrade : ''}
                  disabled={!hwGraded}
                  onChange={(e) => setHwMaxGrade(e.target.value)}
                  required={hwGraded}
                />
              </div>
            </div>
            <label className="checkline">
              <input
                type="checkbox"
                checked={!hwGraded}
                onChange={(e) => setHwGraded(!e.target.checked)}
              />
              <span>Do not grade this homework (no points)</span>
            </label>
            <GroupTargetPicker
              groups={classInfo.groups}
              value={hwGroups}
              onChange={setHwGroups}
            />
            <div className="modal-actions">
              <button type="submit" className="btn btn-primary">
                {editingHwId ? 'Save changes' : 'Post homework'}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setShowHwForm(false)
                  resetHwForm()
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        </Modal>
      )}

      {showAnnForm && (
        <Modal
          title={editingAnnId ? 'Edit announcement' : 'New announcement'}
          onClose={() => {
            setShowAnnForm(false)
            resetAnnForm()
          }}
        >
          <form onSubmit={submitAnnouncement}>
            <div className="field">
              <label htmlFor="ann-title">Title</label>
              <input
                id="ann-title"
                className="input"
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="ann-msg">Message</label>
              <textarea
                id="ann-msg"
                className="input"
                rows={4}
                value={annMsg}
                onChange={(e) => setAnnMsg(e.target.value)}
                required
              />
            </div>
            <GroupTargetPicker
              groups={classInfo.groups}
              value={annGroups}
              onChange={setAnnGroups}
            />
            <div className="modal-actions">
              <button type="submit" className="btn btn-primary">
                {editingAnnId ? 'Save changes' : 'Post'}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setShowAnnForm(false)
                  resetAnnForm()
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        </Modal>
      )}
    </AppShell>
  )
}
