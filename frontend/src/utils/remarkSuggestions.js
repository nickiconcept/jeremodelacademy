/**
 * Build a formal, evidence-based fallback or offline draft remark
 * that keeps Form Master (classroom performance focus) distinct from Principal
 * (overall academic standing & executive commendation) and optionally includes attendance.
 */
export function buildSmartFallbackRemark({
  student = {},
  grades = [],
  attendance = null,
  behavioral = [],
  type = 'teacher',
  average = null,
  term = '',
  classAverage = null,
  position = null,
  totalStudents = 0,
  includeAttendance = false,
}) {
  const fullName = String(student?.full_name || '').trim();
  const firstName = fullName ? fullName.split(/\s+/)[0] : '';
  const studentSeed = Math.abs(parseInt(student?.id, 10) || fullName.length || 1);

  const validGrades = (Array.isArray(grades) ? grades : []).filter(
    (g) => g && g.total_score !== null && g.total_score !== undefined && !Number.isNaN(Number(g.total_score))
  );
  const computedAvg =
    average !== null && average !== undefined && !Number.isNaN(Number(average))
      ? Number(average)
      : validGrades.length > 0
      ? validGrades.reduce((sum, g) => sum + Number(g.total_score || 0), 0) / validGrades.length
      : null;

  const sortedByScore = [...validGrades].sort((a, b) => Number(b.total_score) - Number(a.total_score));
  const bestSubject = sortedByScore[0]?.subject_name || null;
  const secondBest = sortedByScore[1] && Number(sortedByScore[1].total_score) >= 60 ? sortedByScore[1].subject_name : null;
  const weakSubjects = [...validGrades]
    .filter((g) => Number(g.total_score) < 60)
    .sort((a, b) => Number(a.total_score) - Number(b.total_score));
  const lowestWeak = weakSubjects[0]?.subject_name || null;

  const strongBehaviors = (Array.isArray(behavioral) ? behavioral : [])
    .filter((b) => Number(b?.rating || 0) >= 4 && b?.name)
    .map((b) => b.name);
  const topHabit = strongBehaviors[studentSeed % Math.max(strongBehaviors.length, 1)] || null;

  const totalDays = includeAttendance ? Number(attendance?.total || 0) : 0;
  const absentDays = includeAttendance ? Number(attendance?.absent || 0) : 0;
  const goodAttendance = includeAttendance && totalDays > 0 && absentDays === 0;
  const frequentAbsences = includeAttendance && totalDays >= 5 && absentDays / totalDays >= 0.25;

  const subjectPhrase = firstName || 'The student';
  const variant = studentSeed % 3;

  if (type === 'teacher') {
    if (computedAvg === null) {
      return `${subjectPhrase} demonstrates encouraging classroom engagement. Consistent participation in daily academic exercises is recommended for continued advancement.`;
    }

    if (computedAvg >= 75) {
      if (variant === 0) {
        return `${subjectPhrase} demonstrated exemplary mastery this term, particularly in ${bestSubject || 'core subjects'}${secondBest ? ` and ${secondBest}` : ''}. Sustaining this rigorous standard is encouraged.`;
      }
      if (variant === 1) {
        return `${subjectPhrase} achieved distinguished classroom results, led by strong attainment in ${bestSubject || 'assessed subjects'}${topHabit ? ` alongside commendable ${topHabit.toLowerCase()}` : ''}.`;
      }
      return `${subjectPhrase} maintained diligent scholarship in ${bestSubject || 'daily coursework'}${goodAttendance ? ' and exemplary punctuality' : ''}. Continued intellectual curiosity is commended.`;
    }

    if (computedAvg >= 60) {
      if (lowestWeak) {
        return `${subjectPhrase} performed commendably in ${bestSubject || 'several subjects'} this term. Structured revision in ${lowestWeak} is advised to strengthen overall attainment.`;
      }
      if (variant === 0) {
        return `${subjectPhrase} exhibited consistent classroom diligence${bestSubject ? `, notably in ${bestSubject}` : ''}. Sustained independent study will support distinction-level performance.`;
      }
      return `${subjectPhrase} recorded a creditable academic term${topHabit ? ` complemented by commendable ${topHabit.toLowerCase()}` : ''}. Greater depth across all subjects is encouraged.`;
    }

    if (computedAvg >= 50) {
      if (lowestWeak) {
        return `${subjectPhrase} demonstrated capability in ${bestSubject || 'classroom assessments'}. Dedicated practice in ${lowestWeak} is advised to secure stronger future results.`;
      }
      return `${subjectPhrase} showed satisfactory effort in classroom activities this term. More consistent revision and active lesson participation are recommended.`;
    }

    if (frequentAbsences) {
      return `${subjectPhrase} recorded frequent absences that affected academic continuity. Regular attendance alongside focused revision in ${lowestWeak || 'core subjects'} is strongly advised.`;
    }
    return `${subjectPhrase} requires closer academic supervision in ${lowestWeak || 'foundational coursework'} and regular supervised study at home to improve next term.`;
  }

  // Principal voice: formal executive assessment (overall standing, promotion readiness & character).
  const isThirdTerm = String(term || '').toLowerCase().includes('3rd');
  const posNum = Number(position || 0);
  const classAvgNum = classAverage !== null && classAverage !== undefined ? Number(classAverage) : null;

  if (computedAvg === null) {
    return `${subjectPhrase} is encouraged to uphold strong discipline and dedicated scholarship throughout the upcoming academic term.`;
  }

  if (computedAvg >= 75) {
    if (posNum > 0 && posNum <= 3 && totalStudents >= 3) {
      return variant === 0
        ? `An exceptional term overall, attaining position ${posNum} in class. ${subjectPhrase} is commended for exemplary conduct and academic distinction.`
        : `Warm commendation to ${firstName || 'the student'} on securing a top-${posNum} class standing. Maintaining this standard${isThirdTerm ? ' upon advancement' : ' next term'} is anticipated.`;
    }
    return variant === 1
      ? `${subjectPhrase} attained an outstanding overall standing this term. This exemplary commitment to scholarship and character is commended${isThirdTerm ? ' ahead of the new session.' : '.'}`
      : `A distinguished overall performance from ${firstName || 'the student'} this term. Such consistent diligence brings credit to both family and school.`;
  }

  if (computedAvg >= 60) {
    if (classAvgNum && computedAvg >= classAvgNum + 5) {
      return `${subjectPhrase} performed appreciably above the class average this term. Continued dedication is encouraged to attain top academic honours.`;
    }
    return variant === 0
      ? `A commendable overall academic record this term. With sustained focus${isThirdTerm ? ' into the next class level' : ''}, ${firstName || 'the student'} is poised for higher distinction.`
      : `${subjectPhrase} maintained a creditable overall standing and praiseworthy comportment. Further academic refinement next term is encouraged.`;
  }

  if (computedAvg >= 50) {
    return variant === 0
      ? `${subjectPhrase} achieved a satisfactory overall standing. Reinforced home study routines will support greater academic progress next term.`
      : `A steady overall performance from ${firstName || 'the student'} this term. Greater consistency and discipline are advised${isThirdTerm ? ' ahead of the next session.' : ' for the coming term.'}`;
  }

  if (computedAvg >= 40) {
    return `${subjectPhrase} secured a modest pass overall, with clear potential for advancement. Structured parental supervision and consistent revision are advised next term.`;
  }

  return `${subjectPhrase} requires strengthened collaboration between parents and the school to fortify academic foundations. Consistent daily study is strongly recommended next term.`;
}
