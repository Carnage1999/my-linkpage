import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import App from './App'

const ManagePage = lazy(() =>
  import('./pages/manage/ManagePage').then((module) => ({ default: module.ManagePage })),
)

function Spinner() {
  return (
    <div className="route-fallback">
      <p>Loading…</p>
    </div>
  )
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<App />} />
        <Route
          path="/manage"
          element={
            <Suspense fallback={<Spinner />}>
              <ManagePage />
            </Suspense>
          }
        />
      </Routes>
    </BrowserRouter>
  )
}
