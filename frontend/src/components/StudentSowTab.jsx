import React, { useState, useEffect } from 'react';
import api from '../utils/api';
import { CheckCircle, Circle, BookOpen, AlertCircle, Lock } from 'lucide-react';
import LoadingSpinner from './LoadingSpinner';

const StudentSowTab = ({ activeSession, activeTerm, classId, subjects }) => {
  const [selectedSubject, setSelectedSubject] = useState('');
  const [schemes, setSchemes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [permissionDenied, setPermissionDenied] = useState(false);

  useEffect(() => {
    if (selectedSubject) {
      fetchSchemes();
    }
  }, [selectedSubject]);

  const fetchSchemes = async () => {
    setLoading(true);
    setError(null);
    setPermissionDenied(false);
    try {
      const res = await api.get('/sow/student', {
        params: {
          class_id: classId,
          subject_id: selectedSubject,
          term: activeTerm,
          academic_session: activeSession
        }
      });
      setSchemes(res.data);
    } catch (err) {
      console.error('Error fetching scheme of work', err);
      if (err.response && err.response.status === 403) {
        setPermissionDenied(true);
      } else {
        setError('Failed to load scheme of work. Make sure data has been imported.');
      }
    } finally {
      setLoading(false);
    }
  };

  if (permissionDenied) {
    return (
      <div className="glass-panel student-sow">
        <div className="student-sow__locked">
          <Lock size={48} />
          <h2>Feature Locked</h2>
          <p>
            The School Administrator has disabled student access to the Scheme of Work progress tracker at this time.
          </p>
        </div>
      </div>
    );
  }

  const completedCount = schemes.filter(s => s.progress?.status === 'completed').length;

  return (
    <div className="glass-panel student-sow">
      <div className="portal-hero">
        <div className="portal-hero__heading">
          <div className="portal-hero__icon">
            <BookOpen size={24} />
          </div>
          <div>
            <h3>My Syllabus Progress</h3>
            <p>See what topics have been covered in {activeTerm} - {activeSession}</p>
          </div>
        </div>
      </div>

      <div className="student-sow__body">
        <div className="form-group student-sow__filter">
          <label htmlFor="student-sow-subject">Select Subject</label>
          <select
            id="student-sow-subject"
            className="form-control"
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
          >
            <option value="">-- Choose Subject --</option>
            {subjects.map(s => (
              <option key={`subject-${s.id}`} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>

        {loading && (
          <div className="student-sow__loading">
            <LoadingSpinner size="lg" />
          </div>
        )}

        {error && !permissionDenied && (
          <div className="student-sow__error">
            <AlertCircle size={20} style={{ flexShrink: 0, marginTop: '2px' }} />
            <p>{error}</p>
          </div>
        )}

        {!loading && !error && selectedSubject && schemes.length === 0 && (
          <div className="student-sow__empty">
            <BookOpen size={40} />
            <h3>No Syllabus Available</h3>
            <p>The syllabus for this subject is not available yet.</p>
          </div>
        )}

        {!loading && !error && schemes.length > 0 && (
          <>
            <div className="student-sow__overview">
              <span>Progress Overview</span>
              <span className="student-sow__count-pill">
                {completedCount} / {schemes.length} Completed
              </span>
            </div>

            <div className="student-sow__list">
              {schemes.map((scheme) => {
                const isCompleted = scheme.progress?.status === 'completed';
                return (
                  <div key={scheme.id} className={`student-sow__item ${isCompleted ? 'is-completed' : ''}`}>
                    <div className="student-sow__item-copy">
                      <div className="student-sow__item-head">
                        <span className="student-sow__week-badge">Week {scheme.week}</span>
                        <h4>{scheme.topic}</h4>
                      </div>
                      {scheme.sub_topic && (
                        <p className="student-sow__subtopic">{scheme.sub_topic}</p>
                      )}
                    </div>

                    <div className={`student-sow__status ${isCompleted ? 'is-covered' : 'is-pending'}`}>
                      {isCompleted ? <CheckCircle size={17} /> : <Circle size={17} />}
                      <span>{isCompleted ? 'Covered' : 'Pending'}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default StudentSowTab;
