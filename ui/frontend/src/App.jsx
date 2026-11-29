import { useCallback, useEffect, useState } from 'react'
import { Route, Routes } from 'react-router-dom'
import * as api from './api'
import { Layout } from './components/Layout'
import { ToastProvider } from './components/Toast'
import Analysis from './pages/Analysis'
import EvaluationPage from './pages/Evaluation'
import EventsPage from './pages/Events'
import LibraryPage from './pages/Library'
import Overview from './pages/Overview'
import PerformancePage from './pages/Performance'
import SystemPage from './pages/System'
import VisitorsPage from './pages/Visitors'

export default function App() {
  return (
    <ToastProvider>
      <AppShell />
    </ToastProvider>
  )
}

function AppShell() {
  const [jobs, setJobs] = useState([])
  const [referenceRuns, setReferenceRuns] = useState([])
  const [health, setHealth] = useState(null)
  const [jobsError, setJobsError] = useState('')

  const refreshJobs = useCallback(() => {
    api
      .getJobs()
      .then((data) => {
        setJobs(data)
        setJobsError('')
      })
      .catch((e) => setJobsError(api.errorMessage(e, 'Backend API unreachable')))
  }, [])

  useEffect(() => {
    let active = true
    const loadStatic = () => {
      api.getReferenceRuns().then((data) => active && setReferenceRuns(data)).catch(() => {})
      api.getHealth().then((data) => active && setHealth(data)).catch(() => active && setHealth(null))
    }
    loadStatic()
    refreshJobs()
    const jobsTimer = setInterval(refreshJobs, 2000)
    const healthTimer = setInterval(() => {
      api.getHealth().then((data) => active && setHealth(data)).catch(() => active && setHealth(null))
    }, 10000)
    return () => {
      active = false
      clearInterval(jobsTimer)
      clearInterval(healthTimer)
    }
  }, [refreshJobs])

  const activeJob = jobs.find((j) => j.status === 'Running' || j.status === 'Queued') || null

  return (
    <Layout health={health} activeJob={activeJob}>
      <Routes>
        <Route
          path="/"
          element={<Overview jobs={jobs} referenceRuns={referenceRuns} jobsError={jobsError} />}
        />
        <Route path="/library" element={<LibraryPage />} />
        <Route
          path="/analysis"
          element={<Analysis jobs={jobs} jobsError={jobsError} refreshJobs={refreshJobs} />}
        />
        <Route
          path="/events"
          element={<EventsPage jobs={jobs} referenceRuns={referenceRuns} jobsError={jobsError} />}
        />
        <Route
          path="/visitors"
          element={<VisitorsPage jobs={jobs} referenceRuns={referenceRuns} jobsError={jobsError} />}
        />
        <Route
          path="/performance"
          element={<PerformancePage jobs={jobs} referenceRuns={referenceRuns} jobsError={jobsError} />}
        />
        <Route path="/evaluation" element={<EvaluationPage />} />
        <Route path="/system" element={<SystemPage />} />
      </Routes>
    </Layout>
  )
}
