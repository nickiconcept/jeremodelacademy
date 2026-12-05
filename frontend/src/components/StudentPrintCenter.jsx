import React, { useEffect, useMemo, useRef, useState } from 'react';
import html2pdf from 'html2pdf.js';
import api from '../utils/api';
import {
  Printer,
  Download,
  Shuffle,
  KeyRound,
  LayoutGrid,
  CheckSquare,
  Square,
  AlertTriangle,
  CheckCircle2,
  FileText,
  Users
} from 'lucide-react';

const CREDENTIAL_COLUMNS = [
  { key: 'sn', label: 'S/N', defaultChecked: true },
  { key: 'passport_photo', label: 'Passport Photo', defaultChecked: false },
  { key: 'full_name', label: 'Full Name', defaultChecked: true },
  { key: 'admission_number', label: 'Admission Number', defaultChecked: true },
  { key: 'initial_password', label: 'Initial Password', defaultChecked: true },
  { key: 'class_name', label: 'Class', defaultChecked: true },
  { key: 'sex', label: 'Sex / Gender', defaultChecked: false },
  { key: 'date_of_birth', label: 'Date of Birth', defaultChecked: false },
  { key: 'parent_name', label: 'Parent Name', defaultChecked: false },
  { key: 'parent_phone', label: 'Parent Phone', defaultChecked: false },
  { key: 'status', label: 'Status', defaultChecked: false },
  { key: 'password_status', label: 'Password Status', defaultChecked: false }
];

const INITIAL_SELECTED_COLUMNS = CREDENTIAL_COLUMNS.reduce((acc, col) => {
  acc[col.key] = col.defaultChecked;
  return acc;
}, {});

function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function formatSeatNumber(num) {
  return String(Math.max(1, num)).padStart(4, '0');
}

function resolveClassMeta(student, classTierMap) {
  const mappedTier = (classTierMap.get(String(student.class_id ?? '')) || '').toLowerCase();
  const name = (student.class_name || '').trim();
  let tier = mappedTier;
  if (tier !== 'jss' && tier !== 'sss') {
    if (/^(jss?\b|js\s*\d)/i.test(name)) tier = 'jss';
    else if (/^(sss?\b|ss\s*\d)/i.test(name)) tier = 'sss';
    else tier = mappedTier || 'other';
  }
  const suffix = name
    .replace(/^\s*(?:junior\s+secondary\s+school|senior\s+secondary\s+school|jss?|sss?|js|ss)\s*/i, '')
    .replace(/\s+/g, '')
    .toUpperCase();

  return { tier, suffix };
}

function pickBestBucketFromList(bucketsList, usedOnDesk, lastSeatClassKey, preventSameClassOnDesk) {
  const nonEmpty = bucketsList.filter((b) => b.students.length > 0);
  if (!nonEmpty.length) return null;

  let candidates = nonEmpty;
  if (preventSameClassOnDesk) {
    const notOnDeskAndNotPrev = nonEmpty.filter(
      (b) => !usedOnDesk.has(b.classKey) && b.classKey !== lastSeatClassKey
    );
    const notOnDesk = nonEmpty.filter((b) => !usedOnDesk.has(b.classKey));
    const notPrev = nonEmpty.filter((b) => b.classKey !== lastSeatClassKey);

    candidates =
      notOnDeskAndNotPrev.length > 0
        ? notOnDeskAndNotPrev
        : notOnDesk.length > 0
          ? notOnDesk
          : notPrev.length > 0
            ? notPrev
            : nonEmpty;
  }

  let maxLen = -1;
  candidates.forEach((b) => {
    if (b.students.length > maxLen) maxLen = b.students.length;
  });
  const topTied = candidates.filter((b) => b.students.length === maxLen);
  return topTied[Math.floor(Math.random() * topTied.length)];
}

/**
 * Shuffle students per class and assign sequential seat numbers grouped into
 * desks of `seatsPerBench` (2 or 3) with configurable JSS-SSS pairing,
 * same-arm matching (`JSS 1A` <-> `SSS 1A`), desk priority order, and
 * same-class separation.
 */
function generateExamSeating(
  selectedStudents,
  seatsPerBench,
  startSeatNumber,
  {
    classes = [],
    pairJssWithSss = true,
    matchSameArmFirst = true,
    preventSameClassOnDesk = true,
    shuffleDesksAcrossHall = false,
    deskPriorityOrder = 'exact_first', // 'exact_first' | 'mixed_first'
    firstSeatTier = 'jss' // 'jss' | 'sss' | 'balanced'
  } = {}
) {
  if (!selectedStudents.length) {
    return {
      assignments: [],
      desks: [],
      desksWithOverlap: 0,
      totalDesks: 0,
      pairedDesksCount: 0,
      exactPairedDesksCount: 0,
      crossPairedDesksCount: 0,
      remainderDesksCount: 0,
      hasBothJssAndSss: false,
      jssCount: 0,
      sssCount: 0
    };
  }

  const classTierMap = new Map();
  classes.forEach((cls) => {
    if (cls && cls.id != null) {
      classTierMap.set(String(cls.id), cls.tier || '');
    }
  });

  const bucketsMap = new Map();
  let jssCount = 0;
  let sssCount = 0;

  selectedStudents.forEach((student) => {
    const classKey = String(student.class_id ?? student.class_name ?? 'unassigned');
    const { tier, suffix } = resolveClassMeta(student, classTierMap);
    if (tier === 'jss') jssCount += 1;
    else if (tier === 'sss') sssCount += 1;

    if (!bucketsMap.has(classKey)) {
      bucketsMap.set(classKey, {
        classKey,
        className: student.class_name || 'Unassigned',
        tier,
        suffix,
        students: []
      });
    }
    bucketsMap.get(classKey).students.push(student);
  });

  const allBuckets = Array.from(bucketsMap.values());
  allBuckets.forEach((bucket) => {
    bucket.students = shuffleArray(bucket.students);
  });

  const hasBothJssAndSss = jssCount > 0 && sssCount > 0;
  const totalRemaining = () => allBuckets.reduce((sum, b) => sum + b.students.length, 0);
  const tierRemaining = (t) =>
    allBuckets.reduce((sum, b) => (b.tier === t ? sum + b.students.length : sum), 0);

  let lastSeatClassKey = null;
  const exactDesks = [];
  const crossDesks = [];
  const remainderDesks = [];

  const takeFromBucket = (bucket, deskSeats, usedOnDesk) => {
    if (!bucket || !bucket.students.length) return false;
    const student = bucket.students.pop();
    usedOnDesk.add(bucket.classKey);
    lastSeatClassKey = bucket.classKey;
    deskSeats.push({
      ...student,
      tierGroup: bucket.tier,
      classKey: bucket.classKey
    });
    return true;
  };

  // Stage 1: Exact matching class suffixes (e.g. JSS 1A <-> SSS 1A, JSS 2B <-> SSS 2B)
  if (pairJssWithSss && matchSameArmFirst && hasBothJssAndSss) {
    const suffixes = Array.from(
      new Set(allBuckets.filter((b) => b.suffix && (b.tier === 'jss' || b.tier === 'sss')).map((b) => b.suffix))
    ).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    suffixes.forEach((suffix) => {
      const jssBuckets = allBuckets.filter((b) => b.tier === 'jss' && b.suffix === suffix);
      const sssBuckets = allBuckets.filter((b) => b.tier === 'sss' && b.suffix === suffix);

      while (
        jssBuckets.some((b) => b.students.length > 0) &&
        sssBuckets.some((b) => b.students.length > 0)
      ) {
        const deskSeats = [];
        const usedOnDesk = new Set();

        const jRem = jssBuckets.reduce((s, b) => s + b.students.length, 0);
        const sRem = sssBuckets.reduce((s, b) => s + b.students.length, 0);
        const slot0Tier =
          firstSeatTier === 'jss'
            ? 'jss'
            : firstSeatTier === 'sss'
              ? 'sss'
              : jRem >= sRem
                ? 'jss'
                : 'sss';
        const slot1Tier = slot0Tier === 'jss' ? 'sss' : 'jss';

        const firstList = slot0Tier === 'jss' ? jssBuckets : sssBuckets;
        const secondList = slot1Tier === 'jss' ? jssBuckets : sssBuckets;

        const b0 = pickBestBucketFromList(firstList, usedOnDesk, lastSeatClassKey, preventSameClassOnDesk);
        takeFromBucket(b0, deskSeats, usedOnDesk);

        const b1 = pickBestBucketFromList(secondList, usedOnDesk, lastSeatClassKey, preventSameClassOnDesk);
        takeFromBucket(b1, deskSeats, usedOnDesk);

        // If 3-per-desk, fill remaining slot(s) from the largest non-overlapping class
        // (using preferredTier as a tie-breaker so counterpart arms stay balanced)
        for (let slot = 2; slot < seatsPerBench && totalRemaining() > 0; slot += 1) {
          const preferredTier = slot % 2 === 0 ? slot0Tier : slot1Tier;
          const nonOverlapAnyPool = allBuckets.filter((b) => b.students.length > 0 && !usedOnDesk.has(b.classKey));
          const pool = nonOverlapAnyPool.length > 0 ? nonOverlapAnyPool : allBuckets;

          let maxLen = -1;
          pool.forEach((b) => {
            if (b.students.length > maxLen) maxLen = b.students.length;
          });
          const largest = pool.filter((b) => b.students.length === maxLen);
          const largestPreferred = largest.filter((b) => b.tier === preferredTier);
          const tiePool = largestPreferred.length > 0 ? largestPreferred : largest;

          const chosen = pickBestBucketFromList(tiePool, usedOnDesk, lastSeatClassKey, preventSameClassOnDesk);
          if (!chosen) break;
          takeFromBucket(chosen, deskSeats, usedOnDesk);
        }

        exactDesks.push({ stage: 'exact', pairSuffix: suffix, seats: deskSeats });
      }
    });
  }

  // Stage 2: Cross-number JSS <-> SSS pairing for remaining JSS and SSS students
  if (pairJssWithSss && hasBothJssAndSss) {
    while (tierRemaining('jss') > 0 && tierRemaining('sss') > 0) {
      const deskSeats = [];
      const usedOnDesk = new Set();
      const remJss = tierRemaining('jss');
      const remSss = tierRemaining('sss');

      const slot0Tier =
        firstSeatTier === 'jss'
          ? 'jss'
          : firstSeatTier === 'sss'
            ? 'sss'
            : remJss >= remSss
              ? 'jss'
              : 'sss';
      const slot1Tier = slot0Tier === 'jss' ? 'sss' : 'jss';

      for (let slot = 0; slot < seatsPerBench && totalRemaining() > 0; slot += 1) {
        const preferredTier = slot % 2 === 0 ? slot0Tier : slot1Tier;
        const preferredPool = allBuckets.filter((b) => b.tier === preferredTier && b.students.length > 0);
        const preferredNoOverlap = preferredPool.filter((b) => !usedOnDesk.has(b.classKey));
        const anyNoOverlap = allBuckets.filter((b) => b.students.length > 0 && !usedOnDesk.has(b.classKey));

        const pool =
          preferredNoOverlap.length > 0
            ? preferredNoOverlap
            : anyNoOverlap.length > 0
              ? anyNoOverlap
              : preferredPool.length > 0
                ? preferredPool
                : allBuckets;

        const chosen = pickBestBucketFromList(pool, usedOnDesk, lastSeatClassKey, preventSameClassOnDesk);
        if (!chosen) break;
        takeFromBucket(chosen, deskSeats, usedOnDesk);
      }

      crossDesks.push({ stage: 'cross_jss_sss', seats: deskSeats });
    }
  }

  // Stage 3: Remaining students (single tier left, non-JSS/SSS, or pairing disabled)
  while (totalRemaining() > 0) {
    const deskSeats = [];
    const usedOnDesk = new Set();

    for (let slot = 0; slot < seatsPerBench && totalRemaining() > 0; slot += 1) {
      const chosen = pickBestBucketFromList(allBuckets, usedOnDesk, lastSeatClassKey, preventSameClassOnDesk);
      if (!chosen) break;
      takeFromBucket(chosen, deskSeats, usedOnDesk);
    }

    remainderDesks.push({ stage: 'remainder', seats: deskSeats });
  }

  // Order desks according to user preference
  let orderedDesks;
  if (shuffleDesksAcrossHall) {
    orderedDesks = shuffleArray([...exactDesks, ...crossDesks, ...remainderDesks]);
  } else if (deskPriorityOrder === 'mixed_first') {
    orderedDesks = [...crossDesks, ...exactDesks, ...remainderDesks];
  } else {
    orderedDesks = [...exactDesks, ...crossDesks, ...remainderDesks];
  }

  // Assign sequential seat numbers starting at startSeatNumber (0001...) and Desk numbers
  const assignments = [];
  const desks = [];
  let seatCounter = Math.max(1, Number(startSeatNumber) || 1);
  let desksWithOverlap = 0;
  let pairedDesksCount = 0;
  let exactPairedDesksCount = 0;
  let crossPairedDesksCount = 0;
  let remainderDesksCount = 0;

  orderedDesks.forEach((deskObj, idx) => {
    const deskNumber = idx + 1;
    const seenClasses = new Set();
    const seenTiers = new Set();
    let hasOverlap = false;

    const numberedSeats = deskObj.seats.map((seat, slotIdx) => {
      if (seenClasses.has(seat.classKey)) {
        hasOverlap = true;
      }
      seenClasses.add(seat.classKey);
      seenTiers.add(seat.tierGroup);

      const entry = {
        ...seat,
        seatNumber: formatSeatNumber(seatCounter),
        seatNumeric: seatCounter,
        deskNumber,
        deskSlot: slotIdx + 1
      };
      seatCounter += 1;
      assignments.push(entry);
      return entry;
    });

    const isJssSssPaired = seenTiers.has('jss') && seenTiers.has('sss');
    if (hasOverlap) desksWithOverlap += 1;
    if (isJssSssPaired) pairedDesksCount += 1;
    if (deskObj.stage === 'exact') exactPairedDesksCount += 1;
    else if (deskObj.stage === 'cross_jss_sss') crossPairedDesksCount += 1;
    else remainderDesksCount += 1;

    desks.push({
      deskNumber,
      stage: deskObj.stage,
      hasOverlap,
      isJssSssPaired,
      seats: numberedSeats
    });
  });

  return {
    assignments,
    desks,
    desksWithOverlap,
    totalDesks: desks.length,
    pairedDesksCount,
    exactPairedDesksCount,
    crossPairedDesksCount,
    remainderDesksCount,
    hasBothJssAndSss,
    jssCount,
    sssCount
  };
}

export default function StudentPrintCenter({ students = [], classes = [], settings = {} }) {
  const [activeFunction, setActiveFunction] = useState('credentials'); // 'credentials' | 'exam'
  const [isExporting, setIsExporting] = useState(false);

  // Function 1: Student Credentials & Info states
  const [credClassFilter, setCredClassFilter] = useState('all');
  const [credStatusFilter, setCredStatusFilter] = useState('active');
  const [credPasswordFilter, setCredPasswordFilter] = useState('all');
  const [credSearch, setCredSearch] = useState('');
  const [credSortBy, setCredSortBy] = useState('class_name');
  const [credPageBreakByClass, setCredPageBreakByClass] = useState(false);
  const [credOrientation, setCredOrientation] = useState('auto'); // 'auto' | 'portrait' | 'landscape'
  const [selectedColumns, setSelectedColumns] = useState(INITIAL_SELECTED_COLUMNS);
  const [studentPhotos, setStudentPhotos] = useState({});
  const requestedPhotoIdsRef = useRef(new Set());
  const credPrintRef = useRef(null);

  // Function 2: Examination Seating states
  const [examSelectedClassIds, setExamSelectedClassIds] = useState([]);
  const [examStatusFilter, setExamStatusFilter] = useState('active');
  const [seatsPerBench, setSeatsPerBench] = useState(2);
  const [startSeatNumber, setStartSeatNumber] = useState(1);
  const [examOutputMode, setExamOutputMode] = useState('both'); // 'master' | 'slips' | 'both'
  const [examPreviewTab, setExamPreviewTab] = useState('master'); // 'master' | 'slips'
  const [examTitle, setExamTitle] = useState(() => {
    const parts = [settings?.active_term, settings?.active_session].filter(Boolean);
    return parts.length ? `${parts.join(' ')} Examination` : 'School Examination';
  });
  const [examHall, setExamHall] = useState('');
  const [pairJssWithSss, setPairJssWithSss] = useState(true);
  const [matchSameArmFirst, setMatchSameArmFirst] = useState(true);
  const [preventSameClassOnDesk, setPreventSameClassOnDesk] = useState(true);
  const [shuffleDesksAcrossHall, setShuffleDesksAcrossHall] = useState(false);
  const [deskPriorityOrder, setDeskPriorityOrder] = useState('exact_first'); // 'exact_first' | 'mixed_first'
  const [firstSeatTier, setFirstSeatTier] = useState('jss'); // 'jss' | 'sss' | 'balanced'
  const [shuffleNonce, setShuffleNonce] = useState(1);
  const examPrintRef = useRef(null);

  const schoolName = settings?.landing_school_name || settings?.school_name || 'Jere Model Academy';
  const schoolAddress =
    settings?.landing_address ||
    settings?.school_address ||
    'Opposite Jabal-Annur Mosque, New Abuja Road, Jere Kagarko LGA, Kaduna State.';

  // Filtered students for Function 1
  const filteredCredentialStudents = useMemo(() => {
    const query = credSearch.trim().toLowerCase();
    const list = students.filter((s) => {
      if (credClassFilter !== 'all' && String(s.class_id) !== String(credClassFilter)) {
        return false;
      }
      if (credStatusFilter !== 'all' && (s.status || 'active') !== credStatusFilter) {
        return false;
      }
      if (credPasswordFilter === 'initial' && !s.must_change_password) {
        return false;
      }
      if (credPasswordFilter === 'changed' && Boolean(s.must_change_password)) {
        return false;
      }
      if (query) {
        const nameMatch = (s.full_name || '').toLowerCase().includes(query);
        const admMatch = (s.admission_number || '').toLowerCase().includes(query);
        if (!nameMatch && !admMatch) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (credSortBy === 'full_name') {
        return (a.full_name || '').localeCompare(b.full_name || '');
      }
      if (credSortBy === 'admission_number') {
        return (a.admission_number || '').localeCompare(b.admission_number || '');
      }
      const clsCmp = (a.class_name || '').localeCompare(b.class_name || '');
      if (clsCmp !== 0) return clsCmp;
      return (a.full_name || '').localeCompare(b.full_name || '');
    });
  }, [students, credClassFilter, credStatusFilter, credPasswordFilter, credSearch, credSortBy]);

  const credentialGroups = useMemo(() => {
    if (credClassFilter !== 'all' || !credPageBreakByClass) {
      const selectedClassObj = classes.find((c) => String(c.id) === String(credClassFilter));
      return [
        {
          title: credClassFilter === 'all' ? 'All Selected Classes' : (selectedClassObj?.name || 'Selected Class'),
          rows: filteredCredentialStudents
        }
      ];
    }

    const groupsMap = new Map();
    filteredCredentialStudents.forEach((student) => {
      const key = student.class_name || 'Unassigned Class';
      if (!groupsMap.has(key)) groupsMap.set(key, []);
      groupsMap.get(key).push(student);
    });
    return Array.from(groupsMap.entries()).map(([title, rows]) => ({ title, rows }));
  }, [filteredCredentialStudents, credClassFilter, credPageBreakByClass, classes]);

  const activeCredentialColumns = useMemo(
    () => CREDENTIAL_COLUMNS.filter((col) => selectedColumns[col.key]),
    [selectedColumns]
  );

  useEffect(() => {
    if (activeFunction !== 'credentials' || !selectedColumns.passport_photo) return;
    const missingIds = filteredCredentialStudents
      .filter((s) => s.has_passport_photo && !s.passport_photo && !(s.id in studentPhotos) && !requestedPhotoIdsRef.current.has(s.id))
      .map((s) => s.id);
    if (!missingIds.length) return;
    missingIds.forEach((id) => requestedPhotoIdsRef.current.add(id));

    let active = true;
    api.getStudentPhotos(missingIds)
      .then((photosMap) => {
        if (!active || !photosMap) return;
        setStudentPhotos((prev) => ({ ...prev, ...photosMap }));
      })
      .catch(() => {
        missingIds.forEach((id) => requestedPhotoIdsRef.current.delete(id));
      });

    return () => {
      active = false;
    };
  }, [activeFunction, selectedColumns.passport_photo, filteredCredentialStudents, studentPhotos]);

  // Students eligible for Function 2
  const classStudentCounts = useMemo(() => {
    const counts = {};
    students.forEach((s) => {
      if (examStatusFilter !== 'all' && (s.status || 'active') !== examStatusFilter) return;
      const cid = String(s.class_id ?? '');
      counts[cid] = (counts[cid] || 0) + 1;
    });
    return counts;
  }, [students, examStatusFilter]);

  const examSelectedStudents = useMemo(() => {
    if (!examSelectedClassIds.length) return [];
    const selectedSet = new Set(examSelectedClassIds.map(String));
    return students.filter((s) => {
      if (!selectedSet.has(String(s.class_id))) return false;
      if (examStatusFilter !== 'all' && (s.status || 'active') !== examStatusFilter) return false;
      return true;
    });
  }, [students, examSelectedClassIds, examStatusFilter]);

  const examSeating = useMemo(() => {
    // shuffleNonce intentionally triggers a fresh random arrangement on button click
    void shuffleNonce;
    return generateExamSeating(examSelectedStudents, seatsPerBench, startSeatNumber, {
      classes,
      pairJssWithSss,
      matchSameArmFirst,
      preventSameClassOnDesk,
      shuffleDesksAcrossHall,
      deskPriorityOrder,
      firstSeatTier
    });
  }, [
    examSelectedStudents,
    seatsPerBench,
    startSeatNumber,
    shuffleNonce,
    classes,
    pairJssWithSss,
    matchSameArmFirst,
    preventSameClassOnDesk,
    shuffleDesksAcrossHall,
    deskPriorityOrder,
    firstSeatTier
  ]);

  const toggleColumn = (key) => {
    setSelectedColumns((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleExamClass = (classId) => {
    const idStr = String(classId);
    setExamSelectedClassIds((prev) =>
      prev.includes(idStr) ? prev.filter((id) => id !== idStr) : [...prev, idStr]
    );
  };

  const selectAllExamClasses = () => {
    const withStudents = classes
      .filter((c) => (classStudentCounts[String(c.id)] || 0) > 0)
      .map((c) => String(c.id));
    setExamSelectedClassIds(withStudents);
  };

  const handleExportPdf = async (ref, filename, orientation = 'portrait') => {
    const element = ref.current;
    if (!element || isExporting) return;
    setIsExporting(true);

    const originalDisplay = element.style.display;
    if (originalDisplay === 'none') {
      element.style.display = 'block';
    }

    try {
      await html2pdf()
        .set({
          margin: [0.35, 0.35, 0.35, 0.35],
          filename,
          image: { type: 'jpeg', quality: 0.98 },
          html2canvas: { scale: 2, useCORS: true },
          jsPDF: { unit: 'in', format: 'a4', orientation },
          pagebreak: { mode: ['css', 'legacy'] }
        })
        .from(element)
        .save();
    } finally {
      if (originalDisplay === 'none') {
        element.style.display = 'none';
      }
      setIsExporting(false);
    }
  };

  const handleBrowserPrint = (containerId) => {
    const el = document.getElementById(containerId);
    if (!el) {
      window.print();
      return;
    }
    const printWin = window.open('', '_blank', 'width=1024,height=768');
    if (!printWin) {
      window.print();
      return;
    }
    printWin.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>${schoolName} - Print</title>
          <style>
            @page { size: A4; margin: 10mm; }
            body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; padding: 0; }
            table { width: 100%; border-collapse: collapse; }
            th, td { border: 1px solid #cbd5e1; padding: 6px 8px; font-size: 12px; text-align: left; }
            th { background: #f1f5f9; font-weight: 700; }
            .pdf-page-break { page-break-before: always; break-before: page; }
            .seat-slip-card { page-break-inside: avoid; break-inside: avoid; }
          </style>
        </head>
        <body>${el.innerHTML}</body>
      </html>
    `);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => {
      printWin.print();
    }, 250);
  };

  const resolvedCredOrientation =
    credOrientation === 'auto'
      ? activeCredentialColumns.length >= 7
        ? 'landscape'
        : 'portrait'
      : credOrientation;

  const renderCellValue = (student, colKey, index) => {
    switch (colKey) {
      case 'sn':
        return index + 1;
      case 'passport_photo': {
        const photoSrc = student.passport_photo || studentPhotos[student.id];
        return photoSrc ? (
          <img
            src={photoSrc}
            alt={student.full_name}
            style={{ width: '28px', height: '28px', borderRadius: '50%', objectFit: 'cover' }}
          />
        ) : (
          <span style={{ color: '#94a3b8', fontSize: '11px' }}>—</span>
        );
      }
      case 'full_name':
        return <span style={{ fontWeight: 600 }}>{student.full_name || '—'}</span>;
      case 'admission_number':
        return <code style={{ fontWeight: 600 }}>{student.admission_number || '—'}</code>;
      case 'initial_password':
        return (
          <code style={{ fontWeight: 700, color: '#1e3a8a' }}>
            {student.admission_number || '—'}
          </code>
        );
      case 'class_name':
        return student.class_name || 'Unassigned';
      case 'sex':
        return student.sex || '—';
      case 'date_of_birth':
        return student.date_of_birth || '—';
      case 'parent_name':
        return student.parent_name || '—';
      case 'parent_phone':
        return student.parent_phone || '—';
      case 'status':
        return (student.status || 'active').toUpperCase();
      case 'password_status':
        return student.must_change_password ? 'Initial (Unchanged)' : 'Changed';
      default:
        return '—';
    }
  };

  const renderMasterSeatingTable = () => (
    <div style={{ padding: '4px', color: '#0f172a', backgroundColor: '#ffffff' }}>
      <div style={{ textAlign: 'center', borderBottom: '2px solid #1e3a8a', paddingBottom: '10px', marginBottom: '14px' }}>
        <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 800, textTransform: 'uppercase', color: '#1e293b' }}>
          {schoolName}
        </h2>
        <div style={{ fontSize: '11px', color: '#475569', marginTop: '2px' }}>{schoolAddress}</div>
        <div style={{ marginTop: '8px', fontSize: '14px', fontWeight: 700, color: '#1e3a8a' }}>
          {examTitle || 'Examination'} — Master Seating Arrangement
        </div>
        <div style={{ fontSize: '11px', color: '#334155', marginTop: '4px' }}>
          {examHall ? `Venue: ${examHall} | ` : ''}
          Layout: {seatsPerBench} Students per Desk | Total Students: {examSeating.assignments.length} | Total Desks: {examSeating.totalDesks}
        </div>
      </div>

      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
        <thead>
          <tr style={{ backgroundColor: '#1e3a8a', color: '#ffffff' }}>
            <th style={{ border: '1px solid #cbd5e1', padding: '7px 8px', textAlign: 'center', width: '75px' }}>Desk</th>
            <th style={{ border: '1px solid #cbd5e1', padding: '7px 8px', textAlign: 'center', width: '90px' }}>Seat No.</th>
            <th style={{ border: '1px solid #cbd5e1', padding: '7px 8px', textAlign: 'left' }}>Full Name</th>
            <th style={{ border: '1px solid #cbd5e1', padding: '7px 8px', textAlign: 'left', width: '145px' }}>Admission No.</th>
            <th style={{ border: '1px solid #cbd5e1', padding: '7px 8px', textAlign: 'left', width: '120px' }}>Class</th>
            <th style={{ border: '1px solid #cbd5e1', padding: '7px 8px', textAlign: 'center', width: '80px' }}>Sign</th>
          </tr>
        </thead>
        <tbody>
          {examSeating.assignments.map((row) => {
            const deskBg = row.deskNumber % 2 === 0 ? '#f8fafc' : '#ffffff';
            return (
              <tr key={`${row.id}-${row.seatNumber}`} style={{ backgroundColor: deskBg }}>
                <td style={{ border: '1px solid #cbd5e1', padding: '6px 8px', textAlign: 'center', fontWeight: 600 }}>
                  Desk {row.deskNumber}
                </td>
                <td style={{ border: '1px solid #cbd5e1', padding: '6px 8px', textAlign: 'center', fontWeight: 800, color: '#1e3a8a', fontFamily: 'monospace', fontSize: '13px' }}>
                  {row.seatNumber}
                </td>
                <td style={{ border: '1px solid #cbd5e1', padding: '6px 8px', fontWeight: 600 }}>
                  {row.full_name}
                </td>
                <td style={{ border: '1px solid #cbd5e1', padding: '6px 8px', fontFamily: 'monospace' }}>
                  {row.admission_number}
                </td>
                <td style={{ border: '1px solid #cbd5e1', padding: '6px 8px' }}>
                  {row.class_name || 'Unassigned'}
                </td>
                <td style={{ border: '1px solid #cbd5e1', padding: '6px 8px' }} />
              </tr>
            );
          })}
        </tbody>
      </table>

      <div style={{ marginTop: '18px', display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#475569' }}>
        <span>Generated: {new Date().toLocaleDateString()}</span>
        <span>Chief Invigilator Signature: ___________________________</span>
      </div>
    </div>
  );

  const renderSeatSlipsGrid = () => (
    <div style={{ padding: '4px', color: '#0f172a', backgroundColor: '#ffffff' }}>
      <div style={{ textAlign: 'center', marginBottom: '12px', borderBottom: '1px solid #cbd5e1', paddingBottom: '6px' }}>
        <strong style={{ fontSize: '14px', textTransform: 'uppercase', color: '#1e293b' }}>
          {schoolName} — {examTitle || 'Examination'} Seat Slips
        </strong>
        {examHall && <div style={{ fontSize: '11px', color: '#475569' }}>Venue: {examHall}</div>}
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, 1fr)',
          gap: '10px'
        }}
      >
        {examSeating.assignments.map((row) => (
          <div
            key={`slip-${row.id}-${row.seatNumber}`}
            className="seat-slip-card"
            style={{
              border: '1.5px solid #334155',
              borderRadius: '8px',
              padding: '10px 12px',
              backgroundColor: '#ffffff',
              pageBreakInside: 'avoid',
              breakInside: 'avoid',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px dashed #cbd5e1', paddingBottom: '5px' }}>
              <div>
                <div style={{ fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', color: '#475569' }}>
                  {schoolName}
                </div>
                <div style={{ fontSize: '11px', fontWeight: 600, color: '#1e3a8a' }}>
                  {examTitle || 'Examination'}{examHall ? ` • ${examHall}` : ''}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '9px', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>
                  Seat No.
                </div>
                <div style={{ fontSize: '18px', fontWeight: 900, fontFamily: 'monospace', color: '#1e3a8a', lineHeight: 1.1 }}>
                  {row.seatNumber}
                </div>
              </div>
            </div>

            <div style={{ fontSize: '12px', lineHeight: 1.45 }}>
              <div>
                <span style={{ color: '#64748b', fontSize: '11px' }}>Name: </span>
                <strong style={{ color: '#0f172a' }}>{row.full_name}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginTop: '2px' }}>
                <span>
                  <span style={{ color: '#64748b', fontSize: '11px' }}>Adm No: </span>
                  <strong style={{ fontFamily: 'monospace' }}>{row.admission_number}</strong>
                </span>
                <span>
                  <span style={{ color: '#64748b', fontSize: '11px' }}>Class: </span>
                  <strong>{row.class_name || 'Unassigned'}</strong>
                </span>
              </div>
              <div style={{ fontSize: '10px', color: '#64748b', marginTop: '3px' }}>
                Desk {row.deskNumber} (Position {row.deskSlot} of {seatsPerBench})
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="glass-panel" style={{ padding: '24px', backgroundColor: 'var(--bg-surface)' }}>
      {/* Header Banner */}
      <div
        className="no-print"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '15px',
          background: 'linear-gradient(135deg, var(--primary) 0%, #1e3a8a 100%)',
          padding: '24px',
          margin: '-24px -24px 24px -24px',
          borderTopLeftRadius: 'var(--radius-lg)',
          borderTopRightRadius: 'var(--radius-lg)',
          color: 'white',
          boxShadow: '0 4px 15px rgba(0,0,0,0.1)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
          <div
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '50%',
              backgroundColor: 'rgba(255,255,255,0.15)',
              backdropFilter: 'blur(10px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '2px solid rgba(255,255,255,0.4)'
            }}
          >
            <Printer size={24} color="white" />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: '700', letterSpacing: '0.5px' }}>
              Student Print Functions (Admin Only)
            </h3>
            <p style={{ color: 'rgba(255,255,255,0.85)', fontSize: '0.85rem', margin: '4px 0 0 0' }}>
              Export student login credentials or shuffled examination seating arrangements as PDF.
            </p>
          </div>
        </div>

        {/* Mode Switcher */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn"
            onClick={() => setActiveFunction('credentials')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '7px',
              padding: '9px 16px',
              borderRadius: '20px',
              border: '1px solid rgba(255,255,255,0.45)',
              backgroundColor: activeFunction === 'credentials' ? 'white' : 'rgba(255,255,255,0.12)',
              color: activeFunction === 'credentials' ? '#1e3a8a' : 'white',
              fontWeight: 600,
              fontSize: '0.86rem'
            }}
          >
            <KeyRound size={16} /> Credentials & Roster PDF
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => setActiveFunction('exam')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '7px',
              padding: '9px 16px',
              borderRadius: '20px',
              border: '1px solid rgba(255,255,255,0.45)',
              backgroundColor: activeFunction === 'exam' ? 'white' : 'rgba(255,255,255,0.12)',
              color: activeFunction === 'exam' ? '#1e3a8a' : 'white',
              fontWeight: 600,
              fontSize: '0.86rem'
            }}
          >
            <Shuffle size={16} /> Exam Seating Shuffle
          </button>
        </div>
      </div>

      {/* =========================================================
          FUNCTION 1: STUDENT CREDENTIALS & INFO PDF
          ========================================================= */}
      {activeFunction === 'credentials' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Filter Controls */}
          <div
            className="no-print"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
              gap: '12px',
              padding: '16px',
              backgroundColor: 'var(--bg-muted, #f8fafc)',
              borderRadius: '10px',
              border: '1px solid var(--border-color, #e2e8f0)'
            }}
          >
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '5px' }}>Class</label>
              <select
                className="form-control"
                value={credClassFilter}
                onChange={(e) => setCredClassFilter(e.target.value)}
              >
                <option value="all">All Classes</option>
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>{cls.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '5px' }}>Student Status</label>
              <select
                className="form-control"
                value={credStatusFilter}
                onChange={(e) => setCredStatusFilter(e.target.value)}
              >
                <option value="active">Active Only</option>
                <option value="all">All Statuses</option>
                <option value="inactive">Inactive</option>
                <option value="suspended">Suspended</option>
                <option value="graduated">Graduated</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '5px' }}>Password Status</label>
              <select
                className="form-control"
                value={credPasswordFilter}
                onChange={(e) => setCredPasswordFilter(e.target.value)}
              >
                <option value="all">All Students</option>
                <option value="initial">Using Initial Password Only</option>
                <option value="changed">Already Changed Password</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '5px' }}>Sort By</label>
              <select
                className="form-control"
                value={credSortBy}
                onChange={(e) => setCredSortBy(e.target.value)}
              >
                <option value="class_name">Class, then Name</option>
                <option value="full_name">Full Name (A–Z)</option>
                <option value="admission_number">Admission Number</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '5px' }}>Search</label>
              <input
                type="text"
                className="form-control"
                placeholder="Name or admission no..."
                value={credSearch}
                onChange={(e) => setCredSearch(e.target.value)}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '5px' }}>PDF Orientation</label>
              <select
                className="form-control"
                value={credOrientation}
                onChange={(e) => setCredOrientation(e.target.value)}
              >
                <option value="auto">Auto ({resolvedCredOrientation})</option>
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </div>
          </div>

          {/* Selectable Columns */}
          <div
            className="no-print"
            style={{
              padding: '16px',
              backgroundColor: 'var(--bg-surface)',
              borderRadius: '10px',
              border: '1px solid var(--border-color, #e2e8f0)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '10px' }}>
              <strong style={{ fontSize: '0.9rem' }}>Information to Include in PDF</strong>
              {credClassFilter === 'all' && (
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={credPageBreakByClass}
                    onChange={(e) => setCredPageBreakByClass(e.target.checked)}
                  />
                  Start each class on a new PDF page
                </label>
              )}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
              {CREDENTIAL_COLUMNS.map((col) => {
                const checked = Boolean(selectedColumns[col.key]);
                return (
                  <button
                    key={col.key}
                    type="button"
                    onClick={() => toggleColumn(col.key)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '6px 12px',
                      borderRadius: '18px',
                      border: `1px solid ${checked ? 'var(--primary, #2563eb)' : '#cbd5e1'}`,
                      backgroundColor: checked ? 'rgba(37, 99, 235, 0.1)' : 'transparent',
                      color: checked ? 'var(--primary, #1d4ed8)' : 'var(--text-primary, #334155)',
                      fontSize: '0.82rem',
                      fontWeight: checked ? 600 : 500,
                      cursor: 'pointer'
                    }}
                  >
                    {checked ? <CheckSquare size={14} /> : <Square size={14} />}
                    {col.label}
                  </button>
                );
              })}
            </div>

            <div style={{ marginTop: '10px', fontSize: '0.78rem', color: 'var(--text-secondary, #64748b)' }}>
              Note: A student&apos;s initial portal password equals their <strong>Admission Number</strong>. Students marked &ldquo;Changed&rdquo; have already updated their password on first login.
            </div>
          </div>

          {/* Action Bar */}
          <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ fontSize: '0.9rem', fontWeight: 600 }}>
              Showing {filteredCredentialStudents.length} student{filteredCredentialStudents.length === 1 ? '' : 's'}
              {' • '}
              {activeCredentialColumns.length} column{activeCredentialColumns.length === 1 ? '' : 's'} selected
            </div>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={filteredCredentialStudents.length === 0 || activeCredentialColumns.length === 0}
                onClick={() => handleBrowserPrint('student-credentials-print-area')}
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <Printer size={16} /> Print
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={isExporting || filteredCredentialStudents.length === 0 || activeCredentialColumns.length === 0}
                onClick={() => {
                  const clsLabel =
                    credClassFilter === 'all'
                      ? 'all_classes'
                      : (classes.find((c) => String(c.id) === String(credClassFilter))?.name || 'class').replace(/\s+/g, '_');
                  handleExportPdf(credPrintRef, `student_credentials_${clsLabel}.pdf`, resolvedCredOrientation);
                }}
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <Download size={16} /> {isExporting ? 'Generating PDF...' : 'Download PDF'}
              </button>
            </div>
          </div>

          {/* Preview & PDF Target */}
          {activeCredentialColumns.length === 0 ? (
            <div style={{ padding: '24px', textAlign: 'center', color: '#dc2626', border: '1px dashed #fca5a5', borderRadius: '8px' }}>
              Select at least one column above to preview and export.
            </div>
          ) : filteredCredentialStudents.length === 0 ? (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-secondary, #64748b)', border: '1px dashed #cbd5e1', borderRadius: '8px' }}>
              No students match the selected filters.
            </div>
          ) : (
            <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '10px', backgroundColor: '#ffffff', padding: '16px' }}>
              <div id="student-credentials-print-area" ref={credPrintRef} style={{ color: '#0f172a', backgroundColor: '#ffffff' }}>
                {credentialGroups.map((group, groupIdx) => (
                  <div
                    key={group.title}
                    className={groupIdx > 0 ? 'html2pdf__page-break pdf-page-break' : ''}
                    style={{
                      marginBottom: '20px',
                      ...(groupIdx > 0 ? { pageBreakBefore: 'always', breakBefore: 'page' } : {})
                    }}
                  >
                    <div style={{ textAlign: 'center', borderBottom: '2px solid #1e3a8a', paddingBottom: '8px', marginBottom: '12px' }}>
                      <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 800, textTransform: 'uppercase', color: '#1e293b' }}>
                        {schoolName}
                      </h2>
                      <div style={{ fontSize: '11px', color: '#475569', marginTop: '2px' }}>{schoolAddress}</div>
                      <div style={{ fontSize: '13px', fontWeight: 700, color: '#1e3a8a', marginTop: '6px' }}>
                        Student Login Credentials &amp; Information — {group.title} ({group.rows.length})
                      </div>
                    </div>

                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                      <thead>
                        <tr style={{ backgroundColor: '#1e3a8a', color: '#ffffff' }}>
                          {activeCredentialColumns.map((col) => (
                            <th
                              key={col.key}
                              style={{
                                border: '1px solid #cbd5e1',
                                padding: '7px 8px',
                                textAlign: col.key === 'sn' || col.key === 'passport_photo' ? 'center' : 'left',
                                fontWeight: 700
                              }}
                            >
                              {col.label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {group.rows.map((student, idx) => (
                          <tr key={student.id} style={{ backgroundColor: idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                            {activeCredentialColumns.map((col) => (
                              <td
                                key={col.key}
                                style={{
                                  border: '1px solid #cbd5e1',
                                  padding: '6px 8px',
                                  textAlign: col.key === 'sn' || col.key === 'passport_photo' ? 'center' : 'left',
                                  verticalAlign: 'middle'
                                }}
                              >
                                {renderCellValue(student, col.key, idx)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* =========================================================
          FUNCTION 2: EXAMINATION SEATING SHUFFLE (PDF)
          ========================================================= */}
      {activeFunction === 'exam' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Class Multi-Select */}
          <div
            className="no-print"
            style={{
              padding: '16px',
              backgroundColor: 'var(--bg-muted, #f8fafc)',
              borderRadius: '10px',
              border: '1px solid var(--border-color, #e2e8f0)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '10px' }}>
              <strong style={{ fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Users size={16} /> Select Classes to Mix &amp; Shuffle
              </strong>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <select
                  className="form-control"
                  style={{ width: '150px', padding: '5px 8px', fontSize: '0.82rem' }}
                  value={examStatusFilter}
                  onChange={(e) => setExamStatusFilter(e.target.value)}
                >
                  <option value="active">Active Students</option>
                  <option value="all">All Statuses</option>
                </select>
                <button type="button" className="btn btn-secondary" style={{ padding: '5px 10px', fontSize: '0.8rem' }} onClick={selectAllExamClasses}>
                  Select All
                </button>
                <button type="button" className="btn btn-secondary" style={{ padding: '5px 10px', fontSize: '0.8rem' }} onClick={() => setExamSelectedClassIds([])}>
                  Clear
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
              {classes.map((cls) => {
                const count = classStudentCounts[String(cls.id)] || 0;
                const checked = examSelectedClassIds.includes(String(cls.id));
                return (
                  <button
                    key={cls.id}
                    type="button"
                    disabled={count === 0}
                    onClick={() => toggleExamClass(cls.id)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '7px 12px',
                      borderRadius: '18px',
                      border: `1px solid ${checked ? '#1e3a8a' : '#cbd5e1'}`,
                      backgroundColor: checked ? 'rgba(30, 58, 138, 0.12)' : 'white',
                      color: count === 0 ? '#94a3b8' : checked ? '#1e3a8a' : '#334155',
                      fontSize: '0.84rem',
                      fontWeight: checked ? 700 : 500,
                      cursor: count === 0 ? 'not-allowed' : 'pointer',
                      opacity: count === 0 ? 0.65 : 1
                    }}
                  >
                    {checked ? <CheckSquare size={14} /> : <Square size={14} />}
                    {cls.name} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Exam Options */}
          <div
            className="no-print"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
              gap: '12px',
              padding: '16px',
              backgroundColor: 'var(--bg-surface)',
              borderRadius: '10px',
              border: '1px solid var(--border-color, #e2e8f0)'
            }}
          >
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '5px' }}>Exam Title</label>
              <input
                type="text"
                className="form-control"
                value={examTitle}
                onChange={(e) => setExamTitle(e.target.value)}
                placeholder="e.g. 2nd Term Examination"
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '5px' }}>Hall / Venue (Optional)</label>
              <input
                type="text"
                className="form-control"
                value={examHall}
                onChange={(e) => setExamHall(e.target.value)}
                placeholder="e.g. Main Examination Hall"
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '5px' }}>Students per Desk / Seat</label>
              <select
                className="form-control"
                value={seatsPerBench}
                onChange={(e) => setSeatsPerBench(Number(e.target.value))}
              >
                <option value={2}>2 per Desk (0001 &amp; 0002)</option>
                <option value={3}>3 per Desk (0001, 0002 &amp; 0003)</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '5px' }}>Starting Seat Number</label>
              <input
                type="number"
                min={1}
                className="form-control"
                value={startSeatNumber}
                onChange={(e) => setStartSeatNumber(Math.max(1, parseInt(e.target.value, 10) || 1))}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '5px' }}>PDF Output</label>
              <select
                className="form-control"
                value={examOutputMode}
                onChange={(e) => {
                  const val = e.target.value;
                  setExamOutputMode(val);
                  if (val === 'master') setExamPreviewTab('master');
                  else if (val === 'slips') setExamPreviewTab('slips');
                }}
              >
                <option value="both">Both (Master Table + Seat Slips)</option>
                <option value="master">Master Table Only</option>
                <option value="slips">Seat Slips Only</option>
              </select>
            </div>

            {pairJssWithSss && (
              <>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '5px' }}>First Seat on Each Desk</label>
                  <select
                    className="form-control"
                    value={firstSeatTier}
                    onChange={(e) => setFirstSeatTier(e.target.value)}
                  >
                    <option value="jss">JSS First (0001 = JSS, 0002 = SSS)</option>
                    <option value="sss">SSS First (0001 = SSS, 0002 = JSS)</option>
                    <option value="balanced">Balanced / Random</option>
                  </select>
                </div>

                {!shuffleDesksAcrossHall && matchSameArmFirst && (
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '5px' }}>Which Desks Come First</label>
                    <select
                      className="form-control"
                      value={deskPriorityOrder}
                      onChange={(e) => setDeskPriorityOrder(e.target.value)}
                    >
                      <option value="exact_first">Exact Pairs First (1A↔1A, 2B↔2B), then Mixed</option>
                      <option value="mixed_first">Mixed JSS↔SSS First, then Exact Pairs</option>
                    </select>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Shuffle Style Checkboxes */}
          <div
            className="no-print"
            style={{
              padding: '14px 16px',
              backgroundColor: 'var(--bg-muted, #f8fafc)',
              borderRadius: '10px',
              border: '1px solid var(--border-color, #e2e8f0)',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px'
            }}
          >
            <strong style={{ fontSize: '0.88rem' }}>Shuffle Style &amp; Pairing Rules</strong>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={pairJssWithSss}
                  onChange={(e) => setPairJssWithSss(e.target.checked)}
                />
                Pair JSS classes with SSS classes on each desk
              </label>

              {pairJssWithSss && (
                <label style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={matchSameArmFirst}
                    onChange={(e) => setMatchSameArmFirst(e.target.checked)}
                  />
                  Match same class number/arm first (JSS 1A ↔ SSS 1A, JSS 2B ↔ SSS 2B)
                </label>
              )}

              <label style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={preventSameClassOnDesk}
                  onChange={(e) => setPreventSameClassOnDesk(e.target.checked)}
                />
                Ensure no same-class students sit on the same desk
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={shuffleDesksAcrossHall}
                  onChange={(e) => setShuffleDesksAcrossHall(e.target.checked)}
                />
                Shuffle all desks randomly across the hall
              </label>
            </div>
          </div>

          {/* Status & Action Bar */}
          {examSelectedStudents.length > 0 && (
            <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {pairJssWithSss && examSeating.hasBothJssAndSss && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    backgroundColor: examSeating.pairedDesksCount === examSeating.totalDesks ? '#eff6ff' : '#fffbeb',
                    border: `1px solid ${examSeating.pairedDesksCount === examSeating.totalDesks ? '#3b82f6' : '#f59e0b'}`,
                    color: examSeating.pairedDesksCount === examSeating.totalDesks ? '#1e3a8a' : '#92400e',
                    fontSize: '0.85rem'
                  }}
                >
                  {examSeating.pairedDesksCount === examSeating.totalDesks ? (
                    <CheckCircle2 size={18} style={{ flexShrink: 0 }} />
                  ) : (
                    <AlertTriangle size={18} style={{ flexShrink: 0 }} />
                  )}
                  <span>
                    <strong>
                      JSS ↔ SSS Pairing: {examSeating.pairedDesksCount} of {examSeating.totalDesks} desk{examSeating.totalDesks === 1 ? '' : 's'} paired
                    </strong>
                    {matchSameArmFirst ? ` (${examSeating.exactPairedDesksCount} exact arm match, ${examSeating.crossPairedDesksCount} cross-number)` : ''}
                    {' '}• JSS: {examSeating.jssCount}, SSS: {examSeating.sssCount}.
                    {examSeating.pairedDesksCount < examSeating.totalDesks
                      ? ' Extra desks could not be paired cross-tier because one level has more students than the other.'
                      : ''}
                  </span>
                </div>
              )}
              {examSeating.desksWithOverlap > 0 ? (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    backgroundColor: '#fffbeb',
                    border: '1px solid #f59e0b',
                    color: '#92400e',
                    fontSize: '0.85rem'
                  }}
                >
                  <AlertTriangle size={18} style={{ flexShrink: 0 }} />
                  <span>
                    <strong>{examSeating.desksWithOverlap}</strong> desk{examSeating.desksWithOverlap === 1 ? '' : 's'} had same-class students{' '}
                    {preventSameClassOnDesk
                      ? `because one class had more remaining students than others for ${seatsPerBench}-per-desk seating.`
                      : '(same-class desk separation is currently unchecked).'}
                  </span>
                </div>
              ) : (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    backgroundColor: '#ecfdf5',
                    border: '1px solid #10b981',
                    color: '#065f46',
                    fontSize: '0.85rem'
                  }}
                >
                  <CheckCircle2 size={18} style={{ flexShrink: 0 }} />
                  <span>
                    <strong>0 same-class desk overlaps</strong> — every {seatsPerBench}-seat desk separates students by class ({examSeating.assignments.length} students across {examSeating.totalDesks} desks, seats {formatSeatNumber(startSeatNumber)}–{formatSeatNumber(startSeatNumber + examSeating.assignments.length - 1)}).
                  </span>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {examOutputMode === 'both' && (
                    <>
                      <button
                        type="button"
                        className={`btn ${examPreviewTab === 'master' ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => setExamPreviewTab('master')}
                        style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 14px', fontSize: '0.84rem' }}
                      >
                        <FileText size={15} /> Preview Master Table
                      </button>
                      <button
                        type="button"
                        className={`btn ${examPreviewTab === 'slips' ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => setExamPreviewTab('slips')}
                        style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 14px', fontSize: '0.84rem' }}
                      >
                        <LayoutGrid size={15} /> Preview Seat Slips
                      </button>
                    </>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setShuffleNonce((n) => n + 1)}
                    style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                  >
                    <Shuffle size={16} /> Reshuffle Seats
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => handleBrowserPrint('exam-seating-print-area')}
                    style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                  >
                    <Printer size={16} /> Print
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={isExporting}
                    onClick={() => handleExportPdf(examPrintRef, `exam_seating_${examOutputMode}.pdf`, 'portrait')}
                    style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                  >
                    <Download size={16} /> {isExporting ? 'Generating PDF...' : 'Download PDF'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Exam Preview */}
          {examSelectedStudents.length === 0 ? (
            <div style={{ padding: '28px', textAlign: 'center', color: 'var(--text-secondary, #64748b)', border: '1px dashed #cbd5e1', borderRadius: '8px' }}>
              Select two or more classes above to shuffle students and generate seat numbers starting at <strong>{formatSeatNumber(startSeatNumber)}</strong>.
            </div>
          ) : (
            <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '10px', backgroundColor: '#ffffff', padding: '16px' }}>
              {(examOutputMode === 'master' || (examOutputMode === 'both' && examPreviewTab === 'master')) &&
                renderMasterSeatingTable()}
              {(examOutputMode === 'slips' || (examOutputMode === 'both' && examPreviewTab === 'slips')) &&
                renderSeatSlipsGrid()}
            </div>
          )}

          {/* Hidden Full Export Target (handles Master, Slips, or Both with clean page break) */}
          <div id="exam-seating-print-area" ref={examPrintRef} style={{ display: 'none', width: '100%' }}>
            {(examOutputMode === 'master' || examOutputMode === 'both') && renderMasterSeatingTable()}
            {examOutputMode === 'both' && (
              <div
                className="html2pdf__page-break pdf-page-break"
                style={{ pageBreakBefore: 'always', breakBefore: 'page', height: '1px' }}
              />
            )}
            {(examOutputMode === 'slips' || examOutputMode === 'both') && renderSeatSlipsGrid()}
          </div>
        </div>
      )}
    </div>
  );
}
