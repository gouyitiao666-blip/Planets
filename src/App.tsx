import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Universe from './Universe'
import Bloom from './Bloom'
import Nexova404 from './Nexova404'
import PlanetPage from './PlanetPage'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/"
          element={
            <div
              className="min-h-screen bg-[#04030f] tracking-[-0.02em]"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              <Universe />
            </div>
          }
        />
        <Route path="/bloom" element={<Bloom />} />
        <Route path="/world/:name" element={<PlanetPage />} />
        <Route path="*" element={<Nexova404 />} />
      </Routes>
    </BrowserRouter>
  )
}
