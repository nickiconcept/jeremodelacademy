import React, { useState, useEffect, useCallback, useMemo } from 'react';
import api from '../utils/api';
import { buildSmartFallbackRemark } from '../utils/remarkSuggestions';
import { Sparkles, Pencil, Save, X, User, Wand2 } from 'lucide-react';
import Toast from './Toast';

export default function RemarksManager({ classId, term, session, type, generationMode, onBack }) {
  const [students, setStudents] = useState([]);
  const [classRemarks, setClassRemarks] = useState({});
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [selectedReport, setSelectedReport] = useState(null);
  const [counterpartRemark, setCounterpartRemark] = useState('');

  const [currentRemark, setCurrentRemark] = useState('');
  const [includeAttendance, setIncludeAttendance] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isBulkGenerating, setIsBulkGenerating] = useState(false);
  const [isLoadingStudent, setIsLoadingStudent] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [notify, setNotify] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const remarkField = type === 'teacher' ? 'class_teacher_remark' : 'principal_remark';
  const counterpartField = type === 'teacher' ? 'principal_remark' : 'class_teacher_remark';

  const loadStudents = useCallback(async () => {
    setLoading(true);
    try {
      const [allStudents, remarksMap] = await Promise.all([
        api.getStudents(),
        api.getClassRemarks(classId, term, session).catch(() => ({})),
      ]);
      const classStudents = allStudents.filter((s) => s.class_id === classId && (s.status || 'active') === 'active');
      setStudents(classStudents);
      setClassRemarks(remarksMap || {});
    } catch (err) {
      setErrorMsg('Failed to load students: ' + err.message);
    } finally {
      setLoading(false);
    }
  }, [classId, term, session]);

  useEffect(() => {
    setSelectedStudent(null);
    setSelectedReport(null);
    setCounterpartRemark('');
    setCurrentRemark('');
    loadStudents();
  }, [loadStudents]);

  const getStudentStatus = useCallback(
    (studentId) => {
      const row = classRemarks?.[studentId] || classRemarks?.[String(studentId)];
      const text = String(row?.[remarkField] || '').trim();
      if (!text) return 'missing';
      return row?.is_ai_generated ? 'ai' : 'manual';
    },
    [classRemarks, remarkField]
  );

  const missingCount = useMemo(
    () => students.filter((s) => getStudentStatus(s.id) === 'missing').length,
    [students, getStudentStatus]
  );

  const visibleStudents = useMemo(
    () => (statusFilter === 'missing' ? students.filter((s) => getStudentStatus(s.id) === 'missing') : students),
    [students, statusFilter, getStudentStatus]
  );

  const handleSelectStudent = async (student) => {
    setSelectedStudent(student);
    setSelectedReport(null);
    setCurrentRemark('');
    setCounterpartRemark('');
    setErrorMsg('');
    setIsLoadingStudent(true);
    try {
      const [remarks, reportData] = await Promise.all([
        api.getStudentRemarks(student.id, term, session).catch(() => null),
        api.getReportCard(student.id, term, session).catch(() => null),
      ]);
      const resolvedRemarks = remarks || reportData?.remarks || classRemarks?.[student.id] || {};
      setCurrentRemark(resolvedRemarks[remarkField] || '');
      setCounterpartRemark(resolvedRemarks[counterpartField] || '');
      if (reportData) {
        setSelectedReport(reportData);
      }
    } catch {
      // Ignore if no remarks found yet
    } finally {
      setIsLoadingStudent(false);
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
        type,
        include_attendance: includeAttendance,
      });
      if (result.remark) {
        setCurrentRemark(result.remark[remarkField] || '');
        setCounterpartRemark(result.remark[counterpartField] || '');
        setClassRemarks((prev) => ({ ...prev, [selectedStudent.id]: result.remark }));
      }
      setNotify('AI remark generated and saved.');
    } catch (err) {
      setErrorMsg('Failed to generate remark: ' + (err.response?.data?.message || err.response?.data?.error || err.message));
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSmartDraft = async () => {
    if (!selectedStudent) return;
    let report = selectedReport;
    if (!report) {
      setIsLoadingStudent(true);
      try {
        report = await api.getReportCard(selectedStudent.id, term, session);
        setSelectedReport(report);
      } catch {
        report = null;
      } finally {
        setIsLoadingStudent(false);
      }
    }

    const draft = buildSmartFallbackRemark({
      student: report?.student || selectedStudent,
      grades: report?.grades || [],
      attendance: report?.attendance || null,
      behavioral: report?.behavioral || [],
      type,
      term,
      classAverage: report?.class_average ?? null,
      position: report?.position ?? null,
      totalStudents: report?.total_students ?? 0,
      includeAttendance,
    });
    setCurrentRemark(draft);
    setNotify('Smart draft loaded. Review and click Save Remark to store it.');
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
        overwrite,
        include_attendance: includeAttendance,
      });
      const summary = res.summary || {};
      if (summary.last_error && summary.generated === 0) {
        setErrorMsg(summary.last_error);
      } else {
        const extra = summary.insufficient_data ? ` ${summary.insufficient_data} skipped (no grades/attendance yet).` : '';
        const errNote = summary.last_error ? ` Error on remaining: ${summary.last_error}` : '';
        setNotify((res.message || 'Bulk AI remarks complete.') + extra + errNote);
      }
      if (res.remarks) {
        setClassRemarks((prev) => ({ ...prev, ...res.remarks }));
        if (selectedStudent && res.remarks[selectedStudent.id]) {
          setCurrentRemark(res.remarks[selectedStudent.id][remarkField] || '');
          setCounterpartRemark(res.remarks[selectedStudent.id][counterpartField] || '');
        }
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
      const res = await api.saveRemark({
        student_id: selectedStudent.id,
        term,
        academic_year: session,
        class_teacher_remark: type === 'teacher' ? currentRemark : undefined,
        principal_remark: type === 'principal' ? currentRemark : undefined,
      });
      if (res?.remark) {
        setClassRemarks((prev) => ({ ...prev, [selectedStudent.id]: res.remark }));
      }
      setNotify('Remark saved successfully!');
      setSelectedStudent(null);
      setSelectedReport(null);
    } catch (err) {
      setErrorMsg('Failed to save remark: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const snapshotAvg = useMemo(() => {
    const grades = selectedReport?.grades || [];
    if (!grades.length) return null;
    const sum = grades.reduce((acc, g) => acc + Number(g.total_score || 0), 0);
    return (sum / grades.length).toFixed(1);
  }, [selectedReport]);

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
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              borderRadius: '20px',
              border: '1px solid rgba(255,255,255,0.35)',
              backgroundColor: 'rgba(255,255,255,0.12)',
              color: 'white',
              fontSize: '0.82rem',
              fontWeight: 500,
              cursor: 'pointer',
              userSelect: 'none',
            }}
            title="When checked, recorded student attendance will also be factored into generated remarks."
          >
            <input
              type="checkbox"
              checked={includeAttendance}
              onChange={(e) => setIncludeAttendance(e.target.checked)}
              style={{ accentColor: '#38bdf8', cursor: 'pointer' }}
            />
            Include Attendance
          </label>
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
          AI remark generation is currently turned off (<strong>Manual Entry</strong> mode). You can still use <strong>Smart Draft (No AI)</strong> per student, or go to <strong>Settings → Grading &amp; Reports</strong> to enable <strong>AI Auto-Generation (Gemini)</strong>.
        </div>
      )}

      {loading ? (
        <div style={{ padding: '40px', textAlign: 'center' }}>Loading students...</div>
      ) : (
        <div className={`remarks-manager-split${selectedStudent ? '' : ' remarks-manager-split--single'}`}>
          <div style={{ maxHeight: '600px', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
              <h4 style={{ margin: 0, fontSize: '1rem', color: 'var(--text-secondary)' }}>
                Select Student ({visibleStudents.length})
              </h4>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '14px',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: '1px solid var(--border-color)',
                    backgroundColor: statusFilter === 'all' ? 'var(--primary)' : 'var(--bg-primary)',
                    color: statusFilter === 'all' ? '#fff' : 'var(--text-secondary)',
                  }}
                >
                  All ({students.length})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('missing')}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '14px',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: '1px solid var(--border-color)',
                    backgroundColor: statusFilter === 'missing' ? '#d97706' : 'var(--bg-primary)',
                    color: statusFilter === 'missing' ? '#fff' : 'var(--text-secondary)',
                  }}
                >
                  Missing ({missingCount})
                </button>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {visibleStudents.length === 0 ? (
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                  {statusFilter === 'missing' ? 'All active students in this class have a saved remark.' : 'No active students found in this class.'}
                </p>
              ) : (
                visibleStudents.map((student) => {
                  const status = getStudentStatus(student.id);
                  const badgeStyles =
                    status === 'ai'
                      ? { backgroundColor: 'rgba(14, 165, 233, 0.14)', color: '#0284c7', label: 'AI' }
                      : status === 'manual'
                      ? { backgroundColor: 'rgba(16, 185, 129, 0.14)', color: '#059669', label: 'Manual' }
                      : { backgroundColor: 'rgba(245, 158, 11, 0.15)', color: '#d97706', label: 'Missing' };

                  return (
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
                        justifyContent: 'space-between',
                        gap: '12px',
                        transition: 'all 0.2s'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                        <User size={18} style={{ flexShrink: 0, color: selectedStudent?.id === student.id ? 'var(--primary)' : 'var(--text-muted)' }} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: '600', color: selectedStudent?.id === student.id ? 'var(--primary)' : 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis' }}>{student.full_name}</div>
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{student.admission_number}</div>
                        </div>
                      </div>
                      <span
                        style={{
                          flexShrink: 0,
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          padding: '3px 8px',
                          borderRadius: '12px',
                          backgroundColor: badgeStyles.backgroundColor,
                          color: badgeStyles.color,
                        }}
                      >
                        {badgeStyles.label}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {selectedStudent && (
            <div style={{ padding: '24px', borderRadius: '12px', backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', gap: '10px' }}>
                <h3 style={{ margin: 0, fontSize: '1.2rem', color: 'var(--text-primary)' }}>{selectedStudent.full_name}</h3>
                <button className="btn btn-outline" style={{ padding: '4px 8px' }} onClick={() => setSelectedStudent(null)}><X size={16} /></button>
              </div>

              {isLoadingStudent && !selectedReport && (
                <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '0 0 12px 0' }}>Loading student performance summary...</p>
              )}

              {selectedReport && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '14px', fontSize: '0.78rem' }}>
                  {snapshotAvg !== null && (
                    <span style={{ padding: '4px 10px', borderRadius: '6px', backgroundColor: 'var(--bg-primary)', border: '1px solid var(--border-color)', color: 'var(--text-primary)' }}>
                      Term Avg: <strong>{snapshotAvg}%</strong>
                    </span>
                  )}
                  {selectedReport.position && selectedReport.total_students > 0 && (
                    <span style={{ padding: '4px 10px', borderRadius: '6px', backgroundColor: 'var(--bg-primary)', border: '1px solid var(--border-color)', color: 'var(--text-primary)' }}>
                      Position: <strong>{selectedReport.position} / {selectedReport.total_students}</strong>
                    </span>
                  )}
                  {Number(selectedReport.attendance?.total || 0) > 0 && (
                    <span style={{ padding: '4px 10px', borderRadius: '6px', backgroundColor: 'var(--bg-primary)', border: '1px solid var(--border-color)', color: 'var(--text-primary)' }}>
                      Attendance: <strong>{selectedReport.attendance.present}/{selectedReport.attendance.total}</strong>
                    </span>
                  )}
                </div>
              )}

              {counterpartRemark && (
                <div style={{ padding: '12px 14px', marginBottom: '16px', borderRadius: '8px', backgroundColor: 'var(--bg-primary)', border: '1px dashed var(--border-color)' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                    {type === 'principal' ? 'Class Teacher Remark (Read-only Reference)' : 'Principal Remark (Read-only Reference)'}
                  </div>
                  <div style={{ fontSize: '0.88rem', color: 'var(--text-primary)', lineHeight: 1.45 }}>
                    {counterpartRemark}
                  </div>
                </div>
              )}

              <div className="form-group">
                <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                  <span>{type === 'teacher' ? 'Teacher Remark' : 'Principal Remark'}</span>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={handleSmartDraft}
                      disabled={isGenerating || isLoadingStudent}
                      style={{ padding: '6px 12px', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '6px' }}
                    >
                      <Wand2 size={14} />
                      Smart Draft (No AI)
                    </button>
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
                  </div>
                </label>
                <textarea
                  className="form-control"
                  rows={5}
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
