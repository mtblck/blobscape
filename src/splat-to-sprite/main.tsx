import { createRoot } from 'react-dom/client'
import '../shared/theme.css'
import { App } from './App.tsx'
import { startCounting } from '../shared/count.ts'

startCounting()
createRoot(document.getElementById('root')!).render(<App />)
