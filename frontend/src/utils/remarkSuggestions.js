/**
 * Build an evidence-based, simple-English fallback or offline draft remark
 * that keeps Form Master (daily classroom focus) distinct from Principal
 * (overall standing & leadership encouragement) and varies by student.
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

  const totalDays = Number(attendance?.total || 0);
  const absentDays = Number(attendance?.absent || 0);
  const goodAttendance = totalDays > 0 && absentDays === 0;
  const frequentAbsences = totalDays >= 5 && absentDays / totalDays >= 0.25;

  const namePrefix = firstName ? `${firstName} ` : 'This student ';
  const variant = studentSeed % 3;

  if (type === 'teacher') {
    if (computedAvg === null) {
      return `${namePrefix}shows steady classroom promise. More regular practice in daily work will help even more next term.`;
    }

    if (computedAvg >= 75) {
      if (variant === 0) {
        return `${namePrefix}worked very hard in class, especially in ${bestSubject || 'core subjects'}${secondBest ? ` and ${secondBest}` : ''}. Keep up this bright focus!`;
      }
      if (variant === 1) {
        return `What a strong term for ${firstName || 'this student'}, led by great marks in ${bestSubject || 'classwork'}${topHabit ? ` and strong ${topHabit.toLowerCase()}` : ''}. Keep aiming high!`;
      }
      return `${namePrefix}showed great care in ${bestSubject || 'daily lessons'}${goodAttendance ? ' and came to school faithfully' : ''}. Stay curious and ready for new challenges.`;
    }

    if (computedAvg >= 60) {
      if (lowestWeak) {
        return `${namePrefix}did well in ${bestSubject || 'many subjects'} this term. With a little extra practice in ${lowestWeak}, results will be even stronger.`;
      }
      if (variant === 0) {
        return `${namePrefix}gave a steady effort in class${bestSubject ? `, shining in ${bestSubject}` : ''}. Keep reading daily to push into the top tier.`;
      }
      return `${namePrefix}had a good term${topHabit ? ` and showed strong ${topHabit.toLowerCase()}` : ''}. Staying focused on every topic will bring higher scores.`;
    }

    if (computedAvg >= 50) {
      if (lowestWeak) {
        return `${namePrefix}showed real potential${bestSubject ? ` in ${bestSubject}` : ''}. Spending more study time on ${lowestWeak} will make next term much stronger.`;
      }
      return `${namePrefix}tried well in classwork this term. More daily practice at home and asking questions in class will boost results.`;
    }

    if (frequentAbsences) {
      return `${namePrefix}missed several school days, which affected class scores. Attending school daily and practicing ${lowestWeak || 'core lessons'} will help next term.`;
    }
    return `${namePrefix}needs closer guidance with ${lowestWeak || 'daily classwork'} and regular home revision. Step-by-step practice next term will bring steady growth.`;
  }

  // Principal voice: executive, overall standing & next-term/promotion encouragement (no subject listing).
  const isThirdTerm = String(term || '').toLowerCase().includes('3rd');
  const posNum = Number(position || 0);
  const classAvgNum = classAverage !== null && classAverage !== undefined ? Number(classAverage) : null;

  if (computedAvg === null) {
    return `${namePrefix}is encouraged to stay focused and committed to both character and learning in the coming term.`;
  }

  if (computedAvg >= 75) {
    if (posNum > 0 && posNum <= 3 && totalStudents >= 3) {
      return variant === 0
        ? `An impressive term overall, ranking top ${posNum} in class. We are proud of ${firstName || 'your'} hard work and good example.`
        : `Warm congratulations to ${firstName || 'this student'} on finishing top ${posNum}. Keep up this high standard${isThirdTerm ? ' as you move up!' : ' next term!'}`;
    }
    return variant === 1
      ? `${namePrefix}achieved an excellent overall standing this term. Keep this fine discipline and pride in learning${isThirdTerm ? ' into the next class.' : '.'}`
      : `An outstanding overall result from ${firstName || 'this student'}. Your steady attitude and high standards make the school proud.`;
  }

  if (computedAvg >= 60) {
    if (classAvgNum && computedAvg >= classAvgNum + 5) {
      return `${namePrefix}performed solidly above the class average this term. Keep building on this strong foundation for even bigger success.`;
    }
    return variant === 0
      ? `A commendable overall result this term. With steady commitment${isThirdTerm ? ' ahead of the new session' : ''}, ${firstName || 'the student'} can reach the very top.`
      : `${namePrefix}maintained a pleasing overall record and good conduct. Keep working steadily toward even higher excellence.`;
  }

  if (computedAvg >= 50) {
    return variant === 0
      ? `${namePrefix}delivered a satisfactory overall performance. Closer home support and daily reading will unlock higher results next term.`
      : `A steady effort overall from ${firstName || 'this student'}. Stay focused and disciplined to achieve an even stronger result${isThirdTerm ? ' in the next level.' : ' next term.'}`;
  }

  if (computedAvg >= 40) {
    return `${namePrefix}made a fair pass overall, though there is clear room to grow. Stronger study habits at home will build confidence next term.`;
  }

  return `${namePrefix}needs close parent and school partnership to strengthen overall foundation. Consistent daily study and support will help build a better term ahead.`;
}
