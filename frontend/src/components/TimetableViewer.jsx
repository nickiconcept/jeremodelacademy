import React from 'react';
import { Calendar, Clock, User, BookOpen } from 'lucide-react';

export default function TimetableViewer({ timetables, role }) {
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

  if (!timetables || timetables.length === 0) {
    return (
      <div className="timetable-viewer__empty">
        <Calendar size={48} />
        <h4>No Timetable Assigned</h4>
        <p>Your schedule for this term has not been set yet.</p>
      </div>
    );
  }

  // Group by day and sort by start_time
  const grouped = days.map(day => ({
    day,
    entries: timetables
      .filter(t => t.day_of_week === day)
      .sort((a, b) => a.start_time.localeCompare(b.start_time))
  }));

  return (
    <div className="timetable-viewer">
      {grouped.map(({ day, entries }) => (
        <section key={day} className="timetable-viewer__day-card">
          <header className="timetable-viewer__day-header">
            <h5 className="timetable-viewer__day-title">{day}</h5>
            <span className="timetable-viewer__period-count">
              {entries.length} {entries.length === 1 ? 'Period' : 'Periods'}
            </span>
          </header>

          {entries.length === 0 ? (
            <div className="timetable-viewer__free-day">Free Day</div>
          ) : (
            <div className="timetable-viewer__entries">
              {entries.map((t, idx) => (
                <div key={t.id || idx} className="timetable-viewer__entry">
                  <div className="timetable-viewer__time">
                    <Clock size={16} />
                    <span>{t.start_time} - {t.end_time}</span>
                  </div>

                  <div className="timetable-viewer__subject">
                    <BookOpen size={16} />
                    <span>
                      {t.type !== 'class' ? (
                        <span className="timetable-viewer__break">
                          {t.type === 'short_break' ? 'Short Break' : 'Long Break'} {t.activity ? `(${t.activity})` : ''}
                        </span>
                      ) : (
                        t.subject?.name || 'Unknown Subject'
                      )}
                    </span>
                  </div>

                  <div className="timetable-viewer__meta">
                    {role === 'teacher' ? (
                      <span className="timetable-viewer__class-badge">
                        Class: {t.class?.name || 'Unknown'}
                      </span>
                    ) : (
                      t.type === 'class' ? (
                        <>
                          <User size={14} />
                          <span>{t.teacher?.full_name || t.teacher?.name || 'Unassigned'}</span>
                        </>
                      ) : null
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
