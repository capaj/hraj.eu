import dayjs from 'dayjs'

type EventDateLike = {
  date: Date | string
  startTime?: string
}

const pragueDateTime = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Prague',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23'
})

// Event dates and times are stored as calendar values without a time zone.
export function getEventClock(now = new Date()) {
  const [date, time] = pragueDateTime.format(now).split(' ')
  return { date, time }
}

export const getEventDateTime = (event: EventDateLike): Date => {
  const base = dayjs(event.date)
  const [hours = 0, minutes = 0] = (event.startTime || '00:00')
    .split(':')
    .map(Number)
  const withTime = base
    .hour(Number.isFinite(hours) ? hours : 0)
    .minute(Number.isFinite(minutes) ? minutes : 0)
    .second(0)
    .millisecond(0)
  return withTime.isValid() ? withTime.toDate() : new Date()
}
