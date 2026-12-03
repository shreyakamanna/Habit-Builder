import { useState } from 'react'
import { ArrowLeft, Check, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react'
import { useAuth } from './AuthContext.jsx'
import { recordRevisionActivity } from './lib/profileApi.js'

function PlaceholderBanner() {
  return <div className="revision-placeholder"><span>PLACEHOLDER CONTENT</span><p>Questions and verified answers for this topic will be added when you provide the study material.</p></div>
}

function RevisionChoice({ pack, onBack, backLabel, onChoose }) {
  return <section className="revision-panel">
    <button type="button" className="text-back" onClick={onBack}><ArrowLeft size={16} /> {backLabel}</button>
    <p className="eyebrow">REVISION</p><h1>What would you like to try?</h1><p className="journey-lead">{pack.subject} · {pack.topic}</p>
    <PlaceholderBanner />
    <div className="revision-choices"><button type="button" className="revision-choice" onClick={() => onChoose('flashcards')}><span className="revision-choice-number">01</span><span><strong>Flashcards</strong><small>Review one concept at a time</small></span><ChevronRight size={18} /></button><button type="button" className="revision-choice" onClick={() => onChoose('quiz')}><span className="revision-choice-number">02</span><span><strong>Quiz</strong><small>Try a few questions on this topic</small></span><ChevronRight size={18} /></button></div>
  </section>
}

function Flashcards({ pack, onBack, onFinish, saving, saveError }) {
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [visited, setVisited] = useState({})
  const card = pack.flashcards[index]
  const move = (next) => { setIndex(next); setRevealed(false) }
  const reveal = () => {
    if (!revealed) setVisited((current) => ({ ...current, [index]: true }))
    setRevealed((value) => !value)
  }
  return <section className="revision-panel revision-activity">
    <button type="button" className="text-back" onClick={onBack}><ArrowLeft size={16} /> Revision options</button>
    <p className="eyebrow">FLASHCARDS · {pack.subject.toUpperCase()}</p><h1>{pack.topic}</h1>
    <PlaceholderBanner />
    <p className="revision-progress">{index + 1} of {pack.flashcards.length}</p>
    <button type="button" className={`flashcard${revealed ? ' revealed' : ''}`} onClick={reveal} aria-label={revealed ? 'Show flashcard question' : 'Reveal flashcard answer'}>
      <span className="flashcard-label">{revealed ? 'ANSWER' : 'QUESTION'}</span><span className="flashcard-content">{revealed ? card.answer : card.question}</span><span className="flashcard-hint">Tap to {revealed ? 'see question' : 'reveal answer'}</span>
    </button>
    {saveError && <p className="form-message error revision-save-error" role="alert">{saveError}</p>}
    <div className="revision-controls"><button type="button" className="secondary-button" onClick={() => move(Math.max(0, index - 1))} disabled={index === 0}><ChevronLeft size={16} /> Previous</button>{index < pack.flashcards.length - 1 ? <button type="button" className="primary-button" onClick={() => move(index + 1)}>Next <ChevronRight size={16} /></button> : <button type="button" className="primary-button" disabled={saving} onClick={() => onFinish(Object.keys(visited).length)}>{saving ? 'Saving…' : <><Check size={16} /> Finish revision</>}</button>}</div>
    {index < pack.flashcards.length - 1 && <button type="button" className="finish-link" disabled={saving} onClick={() => onFinish(Object.keys(visited).length)}>{saving ? 'Saving…' : 'Finish revision'}</button>}
  </section>
}

function Quiz({ pack, onHome, returnLabel, onRecord, saveError }) {
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState({})
  const [submitted, setSubmitted] = useState(false)
  const [reviewing, setReviewing] = useState(false)
  const questions = pack.quiz
  const question = questions[index]
  const graded = questions.filter((item) => item.correctIndex !== null && item.correctIndex !== undefined).length
  const correct = questions.filter((item, itemIndex) => item.correctIndex !== null && answers[itemIndex] === item.correctIndex).length
  const answeredCount = Object.keys(answers).length
  const incorrect = graded ? graded - correct : 0

  async function submitQuiz() {
    setSubmitted(true)
    await onRecord({ activity_type: 'quiz', questions_answered: answeredCount, correct_answers: correct, graded_questions: graded })
  }

  function retry() { setIndex(0); setAnswers({}); setSubmitted(false); setReviewing(false) }

  if (submitted && reviewing) return <section className="revision-panel quiz-review">
    <button type="button" className="text-back" onClick={() => setReviewing(false)}><ArrowLeft size={16} /> Quiz results</button>
    <p className="eyebrow">ANSWER REVIEW</p><h1>{pack.topic}</h1><PlaceholderBanner />
    <div className="review-list">{questions.map((item, itemIndex) => <article className="review-item" key={itemIndex}><h3>{itemIndex + 1}. {item.question}</h3><p>Your answer: <strong>{answers[itemIndex] === undefined ? 'No answer selected' : item.options[answers[itemIndex]]}</strong></p><p>{item.correctIndex === null ? 'Verified correct answer not available yet.' : <>Correct answer: <strong>{item.options[item.correctIndex]}</strong></>}</p></article>)}</div>
    <button type="button" className="primary-button" onClick={onHome}>Return to {returnLabel}</button>
  </section>

  if (submitted) return <section className="revision-panel quiz-results">
    <div className="result-mark"><Check size={24} /></div><p className="eyebrow">QUIZ RESULTS</p><h1>{pack.topic}</h1><PlaceholderBanner />
    <div className="score-panel"><span className="score-value">{graded ? `${correct}/${graded}` : '—'}</span><span>{graded ? 'score' : 'Not scored yet'}</span></div>
    <div className="score-breakdown"><div><strong>{correct}</strong><span>Correct</span></div><div><strong>{incorrect}</strong><span>Incorrect</span></div><div><strong>{questions.length - graded}</strong><span>Awaiting content</span></div></div>
    <p className="result-explainer">{graded ? `${answeredCount} of ${questions.length} questions answered.` : 'This placeholder quiz has no verified answer key, so answers are not graded.'}</p>
    {saveError && <p className="form-message error revision-save-error" role="alert">{saveError}</p>}<div className="result-actions"><button type="button" className="secondary-button" onClick={() => setReviewing(true)}>Review answers</button><button type="button" className="primary-button" onClick={retry}><RotateCcw size={15} /> Retry quiz</button></div><button type="button" className="finish-link" onClick={onHome}>Return to {returnLabel}</button>
  </section>

  return <section className="revision-panel quiz-panel">
    <button type="button" className="text-back" onClick={onHome}><ArrowLeft size={16} /> {returnLabel}</button>
    <p className="eyebrow">QUIZ · {pack.subject.toUpperCase()}</p><h1>{pack.topic}</h1><PlaceholderBanner />
    <div className="quiz-progress-row"><span>Question {index + 1} of {questions.length}</span><span>{answeredCount} answered</span></div>
    <div className="quiz-progress-track"><span style={{ width: `${((index + 1) / questions.length) * 100}%` }} /></div>
    <article className="quiz-question"><p className="question-number">QUESTION {index + 1}</p><h2>{question.question}</h2></article>
    <div className="quiz-options">{question.options.map((option, optionIndex) => <button type="button" key={optionIndex} className={`quiz-option${answers[index] === optionIndex ? ' selected' : ''}`} aria-pressed={answers[index] === optionIndex} onClick={() => setAnswers((current) => ({ ...current, [index]: optionIndex }))}><span className="option-letter">{String.fromCharCode(65 + optionIndex)}</span><span>{option}</span>{answers[index] === optionIndex && <Check size={16} />}</button>)}</div>
    {saveError && <p className="form-message error revision-save-error" role="alert">{saveError}</p>}<div className="quiz-controls"><button type="button" className="secondary-button" onClick={() => setIndex((value) => Math.max(0, value - 1))} disabled={index === 0}><ChevronLeft size={16} /> Previous</button>{index < questions.length - 1 ? <button type="button" className="primary-button" onClick={() => setIndex((value) => value + 1)}>Next <ChevronRight size={16} /></button> : <button type="button" className="primary-button" onClick={submitQuiz}>Submit quiz <Check size={16} /></button>}</div>
    <button type="button" className="quiz-submit-link" onClick={submitQuiz}>Submit now</button>
  </section>
}

export default function RevisionFlow({ pack, sourceSessionId, onRecord: recordProp, onHome, backLabel = 'Session complete', returnLabel = 'Home' }) {
  const { session } = useAuth()
  const [mode, setMode] = useState('choose')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  async function record(activity) {
    setSaving(true)
    setSaveError('')
    try {
      if (recordProp) await recordProp(sourceSessionId, activity)
      else await recordRevisionActivity(session, sourceSessionId, activity)
      return true
    } catch (error) {
      setSaveError(error.message || 'Revision activity could not be saved.')
      return false
    } finally { setSaving(false) }
  }

  async function finishFlashcards(cardsViewed) {
    if (await record({ activity_type: 'flashcards', cards_viewed: cardsViewed })) onHome()
  }

  if (mode === 'flashcards') return <Flashcards pack={pack} onBack={() => setMode('choose')} onFinish={finishFlashcards} saving={saving} saveError={saveError} />
  if (mode === 'quiz') return <Quiz pack={pack} onHome={onHome} returnLabel={returnLabel} onRecord={record} saveError={saveError} />
  return <RevisionChoice pack={pack} onBack={onHome} backLabel={backLabel} onChoose={(nextMode) => { setSaveError(''); setMode(nextMode) }} />
}
