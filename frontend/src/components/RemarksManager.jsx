import React, { useState, useEffect, useCallback } from 'react';
import api from '../utils/api';
import { Sparkles, Pencil, Save, X, User } from 'lucide-react';
import Toast from './Toast';

export default function RemarksManager({ classId, term, session, type, generationMode, onBack }) {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedStudent, setSelectedStudent] = useState(null);

  const [currentRemark, setCurrentRemark] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isBulkGenerating, setIsBulkGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [notify, setNotify] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const loadStudents = useCallback(async () => {
    setLoading(true);
    try {
      const allStudents = await api.getStudents();
      const classStudents = allStudents.filter((s) => s.class_id === classId && (s.status || 'active') === 'active');
      setStudents(classStudents);
    } catch (err) {
      setErrorMsg('Failed to load students: ' + err.message);
    } finally {
      setLoading(false);
    }
  }, [classId]);

  useEffect(() => {
    setSelectedStudent(null);
    setCurrentRemark('');
    loadStudents();
  }, [loadStudents]);

  const handleSelectStudent = async (student) => {
    setSelectedStudent(student);
    setCurrentRemark('');
    setErrorMsg('');
    try {
      const remarks = await api.getStudentRemarks(student.id, term, session);
      if (remarks) {
        setCurrentRemark(type === 'teacher' ? (remarks.class_teacher_remark || '') : (remarks.principal_remark || ''));
      }
    } catch {
      // Ignore if no remarks found yet
    }
  };

  const handleGenerateAI = async () => {
    if (!selectedStudent) return;
    setIsGenerating(true);
    setErrorMsg('');
    try {
      const result = await api.generateAiRemark({
        student_id: selectedStudent.id,
        term,
        academic_year: session,
        type
      });
      const remarkField = type === 'teacher' ? 'class_teacher_remark' : 'principal_remark';
      setCurrentRemark(result.remark?.[remarkField] || '');
      setNotify('AI remark generated and saved.');
    } catch (err) {
      setErrorMsg('Failed to generate remark: ' + (err.response?.data?.message || err.response?.data?.error || err.message));
    } finally {
      setIsGenerating(false);
    }
  };

  const handleBulkGenerateAI = async (overwrite = false) => {
    if (!classId) return;
    setIsBulkGenerating(true);
    setErrorMsg('');
    setNotify('');
    try {
      const res = await api.generateBulkAiRemarks({
        class_id: classId,
        term,
        academic_year: session,
        type,
        overwrite
      });
      const summary = res.summary || {};
      if (summary.last_error && summary.generated === 0) {
        setErrorMsg(summary.last_error);
      } else {
        const extra = summary.insufficient_data ? ` ${summary.insufficient_data} skipped (no grades/attendance yet).` : '';
        const errNote = summary.last_error ? ` Error on remaining: ${summary.last_error}` : '';
        setNotify((res.message || 'Bulk AI remarks complete.') + extra + errNote);
      }
      if (selectedStudent && res.remarks?.[selectedStudent.id]) {
        const remarkField = type === 'teacher' ? 'class_teacher_remark' : 'principal_remark';
        setCurrentRemark(res.remarks[selectedStudent.id][remarkField] || '');
      }
    } catch (err) {
      setErrorMsg('Bulk AI generation failed: ' + (err.response?.data?.message || err.response?.data?.error || err.message));
    } finally {
      setIsBulkGenerating(false);
    }
  };

  const handleSaveRemark = async () => {
    if (!selectedStudent) return;
    setIsSaving(true);
    setErrorMsg('');
    try {
      await api.saveRemark({
        student_id: selectedStudent.id,
        term,
        academic_year: session,
        class_teacher_remark: type === 'teacher' ? currentRemark : undefined,
        principal_remark: type === 'principal' ? currentRemark : undefined
      });
      setNotify('Remark saved successfully!');
      setSelectedStudent(null);
    } catch (err) {
      setErrorMsg('Failed to save remark: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="glass-panel" style={{ padding: '24px', backgroundColor: 'var(--bg-surface)' }}>
      <Toast message={notify} type="success" onClose={() => setNotify('')} duration={4500} />
      <Toast message={errorMsg} type="error" onClose={() => setErrorMsg('')} duration={6000} />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '15px', background: 'linear-gradient(135deg, var(--primary) 0%, #1e3a8a 100%)', padding: '24px', margin: '-24px -24px 24px -24px', borderTopLeftRadius: 'var(--radius-lg)', borderTopRightRadius: 'var(--radius-lg)', color: 'white', boxShadow: '0 4px 15px rgba(0,0,0,0.1)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
          <div style={{ width: '48px', height: '48px', borderRadius: '50%', backgroundColor: 'rgba(255,255,255,0.15)', backdropFilter: 'blur(10px)', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid rgba(255,255,255,0.4)' }}>
            <Pencil size={24} color="white" />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: '700' }}>Manage {type === 'teacher' ? 'Class Teacher' : 'Principal'} Remarks</h3>
            <p style={{ color: 'rgba(255,255,255,0.85)', fontSize: '0.85rem', margin: '4px 0 0 0' }}>
              Term: {term} | Session: {session} | Mode: {generationMode === 'ai' ? 'AI Auto-Generation Enabled' : 'Manual Entry'}
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          {generationMode === 'ai' && (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => handleBulkGenerateAI(false)}
                disabled={isBulkGenerating || loading || students.length === 0}
                style={{ padding: '8px 16px', display: 'flex', alignItems: 'center', gap: '6px', border: '1px solid rgba(255,255,255,0.45)', backgroundColor: 'rgba(255,255,255,0.92)', color: '#1e3a8a', borderRadius: '20px', fontWeight: 600 }}
              >
                <Sparkles size={15} />
                {isBulkGenerating ? 'Generating Class...' : 'AI Generate Missing for Class'}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => handleBulkGenerateAI(true)}
                disabled={isBulkGenerating || loading || students.length === 0}
                style={{ padding: '8px 14px', display: 'flex', alignItems: 'center', gap: '6px', border: '1px solid rgba(255,255,255,0.4)', backgroundColor: 'rgba(255,255,255,0.15)', color: 'white', borderRadius: '20px', fontSize: '0.82rem' }}
              >
                Regenerate All
              </button>
            </>
          )}
          <button className="btn btn-secondary" onClick={onBack} style={{ padding: '8px 16px', display: 'flex', alignItems: 'center', gap: '6px', border: '1px solid rgba(255,255,255,0.4)', backgroundColor: 'rgba(255,255,255,0.2)', color: 'white', borderRadius: '20px' }}>
            Back
          </button>
        </div>
      </div>

      {generationMode !== 'ai' && (
        <div style={{ padding: '10px 14px', marginBottom: '16px', borderRadius: '8px', backgroundColor: '#fffbeb', border: '1px solid #f59e0b', color: '#92400e', fontSize: '0.84rem' }}>
          AI remark generation is currently turned off (<strong>Manual Entry</strong> mode). To enable Gemini AI remarks, go to <strong>Settings → Grading &amp; Reports</strong> and set <strong>Remark Generation Mode</strong> to <strong>AI Auto-Generation (Gemini)</strong>.
        </div>
      )}

      {loading ? (
        <div style={{ padding: '40px', textAlign: 'center' }}>Loading students...</div>
      ) : (
        <div className={`remarks-manager-split${selectedStudent ? '' : ' remarks-manager-split--single'}`}>
          <div style={{ maxHeight: '600px', overflowY: 'auto' }}>
            <h4 style={{ margin: '0 0 15px 0', fontSize: '1rem', color: 'var(--text-secondary)' }}>Select Student ({students.length})</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {students.length === 0 ? (
                <p>No active students found in this class.</p>
              ) : (
                students.map((student) => (
                  <div
                    key={student.id}
                    onClick={() => handleSelectStudent(student)}
                    style={{
                      padding: '12px 16px',
                      borderRadius: '8px',
                      border: selectedStudent?.id === student.id ? '2px solid var(--primary)' : '1px solid var(--border-color)',
                      backgroundColor: selectedStudent?.id === student.id ? 'var(--primary-light)' : 'var(--bg-primary)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      transition: 'all 0.2s'
                    }}
                  >
                    <User size={18} style={{ color: selectedStudent?.id === student.id ? 'var(--primary)' : 'var(--text-muted)' }} />
                    <div>
                      <div style={{ fontWeight: '600', color: selectedStudent?.id === student.id ? 'var(--primary)' : 'var(--text-primary)' }}>{student.full_name}</div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{student.admission_number}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {selectedStudent && (
            <div style={{ padding: '24px', borderRadius: '12px', backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', gap: '10px' }}>
                <h3 style={{ margin: 0, fontSize: '1.2rem', color: 'var(--text-primary)' }}>{selectedStudent.full_name}</h3>
                <button className="btn btn-outline" style={{ padding: '4px 8px' }} onClick={() => setSelectedStudent(null)}><X size={16} /></button>
              </div>

              <div className="form-group">
                <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <span>{type === 'teacher' ? 'Teacher Remark' : 'Principal Remark'}</span>
                  {generationMode === 'ai' && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={handleGenerateAI}
                      disabled={isGenerating}
                      style={{ padding: '6px 12px', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '6px', backgroundColor: 'var(--primary-light)', color: 'var(--primary)', borderColor: 'var(--primary-light)' }}
                    >
                      <Sparkles size={14} />
                      {isGenerating ? 'Generating...' : 'Auto-Generate via AI'}
                    </button>
                  )}
                </label>
                <textarea
                  className="form-control"
                  rows={6}
                  value={currentRemark}
                  onChange={(e) => setCurrentRemark(e.target.value)}
                  placeholder={`Enter or generate ${type} remark...`}
                  style={{ resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '20px' }}>
                <button
                  className="btn btn-primary"
                  onClick={handleSaveRemark}
                  disabled={isSaving}
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 24px' }}
                >
                  <Save size={18} />
                  {isSaving ? 'Saving...' : 'Save Remark'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
