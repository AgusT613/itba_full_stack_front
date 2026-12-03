import { Loader2 } from 'lucide-react'

export default function Loading() {
  return (
    <div className='w-full min-h-[60vh] flex flex-col items-center justify-center gap-3 text-center'>
      <Loader2 className='w-8 h-8 animate-spin text-primary-600 dark:text-primary-300' />
      <p className='text-sm font-medium text-foreground/80'>
        Cargando tu Homebanking...
      </p>
    </div>
  )
}
