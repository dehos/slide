import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { UndoBar } from './components/UndoBar.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
    <UndoBar />
  </StrictMode>,
)
