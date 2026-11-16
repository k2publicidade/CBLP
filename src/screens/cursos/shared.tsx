import { Video, FileText, BookOpen, Radio } from 'lucide-react'
import type { Course, Enrollment, Lesson } from '../../data/types'
import type { Db } from '../../data/store'
import { Pill } from '../../ui'
import { cx } from '../../data/util'

export const allLessons = (c: Course): Lesson[] => c.modules.flatMap((m) => m.lessons)

export function courseProgress(c: Course, en?: Enrollment): number {
  const ls = allLessons(c)
  if (!en || !ls.length) return en?.status === 'concluida' ? 100 : 0
  return Math.round((ls.filter((l) => en.completedLessonIds.includes(l.id)).length / ls.length) * 100)
}

export const lessonsDone = (c: Course, en?: Enrollment) => !!en && allLessons(c).every((l) => en.completedLessonIds.includes(l.id))

/** Próxima aula a abrir: a última aberta se ainda não concluída, senão a primeira pendente. */
export function nextLesson(c: Course, en?: Enrollment): Lesson | undefined {
  const ls = allLessons(c)
  if (!en) return ls[0]
  const last = ls.find((l) => l.id === en.lastLessonId)
  if (last && !en.completedLessonIds.includes(last.id)) return last
  return ls.find((l) => !en.completedLessonIds.includes(l.id)) ?? last ?? ls[0]
}

export const myEnrollment = (db: Db, courseId: string, personId: string) =>
  db.enrollments.find((e) => e.courseId === courseId && e.personId === personId && e.status !== 'cancelada')

export const bestScore = (en?: Enrollment) => (en?.attempts.length ? Math.max(...en.attempts.map((a) => a.score)) : undefined)

export const KIND: Record<Lesson['kind'], { label: string; Icon: typeof Video }> = {
  video: { label: 'Vídeo', Icon: Video },
  texto: { label: 'Leitura', Icon: BookOpen },
  material: { label: 'Material de apoio', Icon: FileText },
  ao_vivo: { label: 'Encontro ao vivo', Icon: Radio },
}

export const DELIVERY: Record<Course['delivery'], { label: string; tone: 'ok' | 'info' | 'warn' }> = {
  app: { label: 'No app', tone: 'ok' },
  integrada: { label: 'Plataforma integrada', tone: 'info' },
  externa: { label: 'Plataforma externa', tone: 'warn' },
}

export const COURSE_STATUS: Record<Course['status'], { label: string; tone: 'neutral' | 'warn' | 'ok' }> = {
  rascunho: { label: 'Rascunho', tone: 'neutral' },
  em_revisao: { label: 'Em revisão', tone: 'warn' },
  publicado: { label: 'Publicado', tone: 'ok' },
}

export const DeliveryPill = ({ d }: { d: Course['delivery'] }) => <Pill tone={DELIVERY[d].tone}>{DELIVERY[d].label}</Pill>

/** Capa gerada: anilhas vistas de frente, na cor do curso. Desenho fixo, legível nos dois temas. */
export function Cover({ hue, title, className, compact }: { hue: number; title?: string; className?: string; compact?: boolean }) {
  const base = `hsl(${hue} 48% 26%)`
  const mid = `hsl(${hue} 52% 38%)`
  const light = `hsl(${(hue + 18) % 360} 70% 62%)`
  return (
    <div className={cx('relative overflow-hidden', className)} style={{ background: base }}>
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 320 140" preserveAspectRatio="xMaxYMid slice" aria-hidden>
        <rect width="320" height="140" fill={base} />
        <g transform="translate(250 70)">
          <circle r="96" fill={mid} />
          <circle r="80" fill="none" stroke={light} strokeOpacity=".35" strokeWidth="2" />
          <circle r="62" fill={base} />
          <circle r="48" fill="none" stroke={light} strokeOpacity=".5" strokeWidth="6" />
          <circle r="22" fill={mid} />
          <circle r="9" fill="#E8B23A" />
        </g>
        <g transform="translate(118 140)">
          <circle r="54" fill="none" stroke={light} strokeOpacity=".22" strokeWidth="14" />
        </g>
        <rect x="0" y="66" width="320" height="8" fill="#F4F6FA" fillOpacity=".14" />
      </svg>
      {title && (
        <div className={cx('relative flex h-full flex-col justify-end', compact ? 'p-3' : 'p-4')}>
          <div className={cx('max-w-[78%] font-display font-bold leading-[1.05] text-white', compact ? 'text-[17px]' : 'text-[24px]')} style={{ textWrap: 'balance' } as React.CSSProperties}>{title}</div>
        </div>
      )}
    </div>
  )
}
