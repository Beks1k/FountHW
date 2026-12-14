import { useState, useEffect, useMemo, useRef } from 'react'
import { auth, db } from '../firebase'
import {
  collection,
  query,
  where,
  onSnapshot,
  addDoc,
  deleteDoc,
  doc,
} from 'firebase/firestore'
import SystemBanner from './SystemBanner'
import Profile from './Profile'
import Modal from './Modal'
import { useToast, useConfirm } from './FeedbackProvider'
import AppShell from './AppShell'
import ParentPinCard from './ParentPinCard'

const todayStr = () => new Date().toLocaleDateString('en-CA')

export default function StudentDashboard({ userData }) {
  const toast = useToast()
  const confirm = useConfirm()
  const [tab, setTab] = useState('homework')
  const [homework, setHomework] = useState([])
  const [announcements, setAnnouncements] = useState([])
  const [submissions, setSubmissions] = useState([])
  const [submittedHwIds, setSubmittedHwIds] = useState(new Set())
  const [classInfo, setClassInfo] = useState({ name: '', groups: {} })
  const [selectedId, setSelectedId] = useState(null)
  const [hwFilter, setHwFilter] = useState('todo')
  const [error, setError] = useState('')
  const inFlight = useRef(new Set())

  useEffect(() => {
    if (!userData.classId) return
    const unsubs = []
    const onError = () =>
      setError('Some class data could not be loaded. Check your connection.')

    unsubs.push(
      onSnapshot(
        doc(db, 'classes', userData.classId),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data()
            setClassInfo({ name: d.name || '', groups: d.groups || {} })
          }
        },
        onError
      )
    )

    const mergeDocs = (snaps) => {
      const map = new Map()
      snaps.forEach((docs) => {
        if (!docs) return
        docs.forEach((d) => map.set(d.id, { id: d.id, ...d.data() }))
      })
      return Array.from(map.values()).sort((a, b) =>
        (b.createdAt || '').localeCompare(a.createdAt || '')
      )
    }

    const subscribeTargeted = (collName, setter) => {
      const everyone = query(
        collection(db, collName),
        where('classId', '==', userData.classId),
        where('groupIds', 'array-contains', '*')
      )
      const snaps = []
      const update = () => setter(mergeDocs(snaps))
      const list = [
        onSnapshot(
          everyone,
          (s) => {
            snaps[0] = s.docs
            update()
          },
          onError
        ),
      ]
      if (userData.groupId) {
        const mine = query(
          collection(db, collName),
          where('classId', '==', userData.classId),
          where('groupIds', 'array-contains', userData.groupId)
        )
        list.push(
          onSnapshot(
            mine,
            (s) => {
              snaps[1] = s.docs
              update()
            },
            onError
          )
        )
      }
      return list
    }

    unsubs.push(...subscribeTargeted('homework', setHomework))
    unsubs.push(...subscribeTargeted('announcements', setAnnouncements))

    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'submissions'),
          where('classId', '==', userData.classId),
          where('studentId', '==', auth.currentUser.uid)
        ),
        (snap) => {
          setSubmissions(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
        },
        onError
      )
    )

    return () => unsubs.forEach((unsub) => unsub())
  }, [userData.classId, userData.groupId])

  // Once the server copy of a submission arrives, drop the optimistic flag.
  useEffect(() => {
    if (submittedHwIds.size === 0 || submissions.length === 0) return
    setSubmittedHwIds((prev) => {
      const next = new Set(prev)
      submissions.forEach((s) => next.delete(s.homeworkId))
      return next.size === prev.size ? prev : next
    })
  }, [submissions, submittedHwIds])

  const submissionFor = (hwId) =>
    submissions.find((s) => s.homeworkId === hwId) || null

  const isPending = (hw) =>
    !submissionFor(hw.id) && !submittedHwIds.has(hw.id)

  const markDone = async (hwId) => {
    if (
      inFlight.current.has(hwId) ||
      submittedHwIds.has(hwId) ||
      submissionFor(hwId)
    ) {
      return
    }
    inFlight.current.add(hwId)
    setSubmittedHwIds((prev) => new Set(prev).add(hwId))
    try {
      await addDoc(collection(db, 'submissions'), {
        homeworkId: hwId,
        classId: userData.classId,
        studentId: auth.currentUser.uid,
        studentName: userData.username,
        status: 'done',
        submittedAt: new Date().toISOString(),
        grade: null,
      })
      toast('Marked as done', 'success')
    } catch (err) {
      setSubmittedHwIds((prev) => {
        const next = new Set(prev)
        next.delete(hwId)
        return next
      })
      toast('Could not save that. Check your connection and try again.', 'error')
    } finally {
      inFlight.current.delete(hwId)
    }
  }

  const undoDone = async (sub) => {
    if (!sub || sub.status !== 'done') return
    const ok = await confirm({
      title: 'Undo this submission?',
      message:
        'The homework goes back to your To do list. You can mark it done again later.',
      confirmLabel: 'Undo',
      danger: false,
    })
    if (!ok) return
    try {
      await deleteDoc(doc(db, 'submissions', sub.id))
      toast('Submission undone', 'success')
    } catch (err) {
      toast('Could not undo that. Check your connection and try again.', 'error')
    }
  }

  const isGraded = (hw) => hw?.graded !== false
  const selectedHw = homework.find((h) => h.id === selectedId) || null
  const myGroupName = userData.groupId ? classInfo.groups[userData.groupId] : null

  const targetLabel = (groupIds) => {
    const ids = groupIds || []
    if (ids.length === 0 || ids.includes('*')) return 'Everyone'
    return ids.map((id) => classInfo.groups[id] || 'Unknown group').join(', ')
  }

  const pending = useMemo(
    () => homework.filter((hw) => isPending(hw)),
    [homework, submissions, submittedHwIds]
  )
  const done = useMemo(
    () => homework.filter((hw) => !isPending(hw)),
    [homework, submissions, submittedHwIds]
  )
  const graded = useMemo(
    () => submissions.filter((s) => s.status === 'graded'),
    [submissions]
  )

  const filteredHomework = useMemo(() => {
    if (hwFilter === 'todo') return pending
    if (hwFilter === 'done') return done
    return homework
  }, [hwFilter, pending, done, homework])

  const average = useMemo(() => {
    if (graded.length === 0) return null
    const sum = graded.reduce((acc, s) => {
      const hw = homework.find((h) => h.id === s.homeworkId)
      const max = hw?.maxGrade || 100
      return acc + (s.grade / max) * 100
    }, 0)
    return Math.round((sum / graded.length) * 10) / 10
  }, [graded, homework])

  const nextDue = useMemo(() => {
    const today = todayStr()
    const upcoming = pending
      .map((hw) => hw.dueDate)
      .filter((date) => date && date >= today)
      .sort()
    if (upcoming.length === 0) return null
    const days = Math.ceil(
      (new Date(`${upcoming[0]}T00:00:00`).getTime() -
        new Date(`${today}T00:00:00`).getTime()) /
        86400000
    )
    return {
      label: days === 0 ? 'Today' : days === 1 ? '1 day' : `${days} days`,
      date: upcoming[0],
    }
  }, [pending])

  const overdue = useMemo(() => {
    const today = todayStr()
    return pending.filter((hw) => hw.dueDate && hw.dueDate < today).length
  }, [pending])

  const nav = [
    {
      label: 'Class',
      items: [
        { id: 'homework', label: 'Homework', badge: pending.length },
        { id: 'announcements', label: 'Announcements' },
        { id: 'grades', label: 'Grades' },
      ],
    },
    { label: 'You', items: [{ id: 'profile', label: 'Profile' }] },
  ]

  return (
    <AppShell
      userData={userData}
      nav={nav}
      active={tab}
      onNavigate={setTab}
      title={classInfo.name || 'Class'}
      subtitle={
        tab === 'homework'
          ? `${pending.length} task${pending.length === 1 ? '' : 's'} left`
          : tab === 'announcements'
          ? 'Messages from your teacher'
          : 'Your marks so far'
      }
      actions={
        myGroupName ? <span className="chip accent dot">{myGroupName}</span> : null
      }
    >
      <SystemBanner />

      {error && (
        <div className="note error" role="alert" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      {tab === 'homework' && (
        <>
          <div className="grid grid-4" style={{ marginBottom: 18 }}>
            <div className="stat accent">
              <div className="stat-label">To do</div>
              <div className="stat-value">{pending.length}</div>
              <div className="stat-note">of {homework.length}</div>
            </div>
            <div className="stat green">
              <div className="stat-label">Done</div>
              <div className="stat-value">{done.length}</div>
              <div className="stat-note">submitted</div>
            </div>
            <div className="stat">
              <div className="stat-label">Average</div>
              <div className="stat-value">{average != null ? average : '—'}</div>
              <div className="stat-note">percent</div>
            </div>
            <div className={overdue > 0 ? 'stat red' : 'stat amber'}>
              <div className="stat-label">{overdue > 0 ? 'Overdue' : 'Next due'}</div>
              <div className="stat-value">
                {overdue > 0 ? overdue : nextDue ? nextDue.label : '—'}
              </div>
              <div className="stat-note">
                {overdue > 0
                  ? 'task waiting'
                  : nextDue
                  ? new Date(`${nextDue.date}T00:00:00`).toLocaleDateString()
                  : 'nothing due'}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-head">
              <div>
                <div className="card-title">Homework</div>
                <div className="card-sub">Only what is for your group</div>
              </div>
              <div className="chip">{pending.length} pending</div>
            </div>

            {homework.length > 0 && (
              <div className="review-filters" role="group" aria-label="Filter homework">
                {[
                  ['todo', `To do (${pending.length})`],
                  ['done', `Done (${done.length})`],
                  ['all', `All (${homework.length})`],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={`review-filter ${hwFilter === id ? 'active' : ''}`}
                    aria-pressed={hwFilter === id}
                    onClick={() => setHwFilter(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {homework.length === 0 ? (
              <div className="empty">No homework assigned yet</div>
            ) : filteredHomework.length === 0 ? (
              <div className="empty">
                {hwFilter === 'todo'
                  ? 'Nothing left to do. Nice work.'
                  : 'Nothing here yet.'}
              </div>
            ) : (
              <div className="list">
                {filteredHomework.map((hw) => {
                  const sub = submissionFor(hw.id)
                  const optimistic = !sub && submittedHwIds.has(hw.id)
                  const max = hw.maxGrade || 100
                  const isOverdue = hw.dueDate && hw.dueDate < todayStr() && isPending(hw)

                  return (
                    <div
                      key={hw.id}
                      className="row clickable"
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedId(hw.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          setSelectedId(hw.id)
                        }
                      }}
                      style={{
                        flexDirection: 'column',
                        alignItems: 'stretch',
                        gap: 10,
                      }}
                    >
                      <div className="row-main">
                        <div className="row-title">{hw.title}</div>
                        <div className="row-meta">
                          Due {hw.dueDate || '—'} ·{' '}
                          {isGraded(hw) ? `${max} points` : 'Not graded'}
                        </div>
                        {hw.description && (
                          <div
                            className="row-meta"
                            style={{
                              marginTop: 4,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {hw.description}
                          </div>
                        )}
                        <div className="row-badges">
                          <span className="chip accent">{targetLabel(hw.groupIds)}</span>
                          {isOverdue && <span className="chip red dot">Overdue</span>}
                          {sub?.status === 'graded' ? (
                            <span className="chip green dot">
                              Graded {sub.grade}/{max}
                            </span>
                          ) : sub?.status === 'done' || optimistic ? (
                            <span className="chip amber dot">Submitted</span>
                          ) : (
                            <span className="chip">Not started</span>
                          )}
                        </div>
                      </div>
                      {!sub && !optimistic && (
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            markDone(hw.id)
                          }}
                        >
                          Mark done
                        </button>
                      )}
                      {sub?.status === 'done' && (
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            undoDone(sub)
                          }}
                        >
                          Undo
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </>
      )}

      {tab === 'announcements' && (
        <div className="card">
          <div className="card-head">
            <div>
              <div className="card-title">Announcements</div>
              <div className="card-sub">From your teacher</div>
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
                    <div className="row-meta" style={{ whiteSpace: 'pre-wrap' }}>
                      {ann.message}
                    </div>
                    <div className="row-badges">
                      <span className="chip accent">{targetLabel(ann.groupIds)}</span>
                      <span className="chip">
                        {ann.createdAt
                          ? new Date(ann.createdAt).toLocaleDateString()
                          : '—'}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'profile' && (
        <>
          <ParentPinCard userData={userData} />
          <Profile userData={userData} className={classInfo.name} />
        </>
      )}

      {tab === 'grades' && (
        <div className="card">
          <div className="card-head">
            <div>
              <div className="card-title">Your grades</div>
              <div className="card-sub">
                {graded.length} graded · average {average != null ? `${average}%` : '—'}
              </div>
            </div>
          </div>

          {graded.length === 0 ? (
            <div className="empty">
              Nothing graded yet. Your teacher will mark your work as it comes in.
            </div>
          ) : (
            <div className="list">
              {graded.map((sub) => {
                const hw = homework.find((h) => h.id === sub.homeworkId)
                const max = hw?.maxGrade || 100
                const percent = Math.round((sub.grade / max) * 1000) / 10
                return (
                  <div key={sub.id} className="row">
                    <div className="row-main">
                      <div className="row-title">{hw?.title || 'Homework'}</div>
                      <div className="row-meta">
                        {targetLabel(hw?.groupIds)} · out of {max}
                      </div>
                    </div>
                    <div className="row-actions">
                      <span className="chip green dot">
                        {sub.grade}/{max}
                      </span>
                      <span className="chip">{percent}%</span>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {selectedHw && (
        <HomeworkDetail
          hw={selectedHw}
          sub={submissionFor(selectedHw.id)}
          optimistic={submittedHwIds.has(selectedHw.id)}
          targetLabel={targetLabel(selectedHw.groupIds)}
          graded={isGraded(selectedHw)}
          onClose={() => setSelectedId(null)}
          onDone={() => markDone(selectedHw.id)}
          onUndo={() => undoDone(submissionFor(selectedHw.id))}
        />
      )}
    </AppShell>
  )
}

function HomeworkDetail({
  hw,
  sub,
  optimistic,
  targetLabel,
  graded,
  onClose,
  onDone,
  onUndo,
}) {
  const max = hw.maxGrade || 100
  return (
    <Modal title={hw.title} onClose={onClose}>
      <div className="field">
        <div className="stat-label">Homework</div>
        <p style={{ lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>
          {hw.description || 'No description provided.'}
        </p>
      </div>

      <div className="grid grid-2">
        <div className="field">
          <div className="stat-label">Due date</div>
          <div>{hw.dueDate || '—'}</div>
        </div>
        <div className="field">
          <div className="stat-label">Maximum points</div>
          <div>{graded ? max : 'Not graded'}</div>
        </div>
      </div>

      <div className="row-badges" style={{ marginBottom: 6 }}>
        <span className="chip accent">{targetLabel}</span>
        {sub?.status === 'graded' ? (
          <span className="chip green dot">
            Graded {sub.grade}/{max}
          </span>
        ) : sub || optimistic ? (
          <span className="chip amber dot">Submitted</span>
        ) : (
          <span className="chip">Not started</span>
        )}
      </div>

      <div className="modal-actions">
        {!sub && !optimistic && (
          <button className="btn btn-primary" onClick={onDone}>
            Mark as done
          </button>
        )}
        {sub?.status === 'done' && (
          <button className="btn btn-ghost" onClick={onUndo}>
            Undo submission
          </button>
        )}
        <button className="btn btn-ghost" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  )
}
