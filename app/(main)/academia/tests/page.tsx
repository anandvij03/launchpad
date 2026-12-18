"use client";

import { useState, useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { useNow } from "@/lib/hooks";
import { useFeedback } from "@/components/ui/feedback";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { 
  ClipboardCheck, Calendar, Target, CheckCircle2, Circle, 
  Clock, ExternalLink, Plus, Pencil, Trash2, ChevronDown, 
  ChevronUp, BookOpen, Award, ArrowLeft, Link as LinkIcon,
  Activity, GraduationCap, FileText, TrendingUp, TrendingDown,
  Sparkles, BarChart3, Check, Loader2, Send
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog } from "@/components/ui/dialog";
import { cn, formatDate, toSafeExternalUrl, toDateInputValue, fromDateInputValue } from "@/lib/utils";

const PRESET_TESTS = ["GRE", "TOEFL", "IELTS", "GMAT", "GATE"];

const MOCK_SOURCES: Record<string, string[]> = {
  GRE: [
    "ETS PowerPrep Online (Free)",
    "ETS PowerPrep PLUS 1",
    "ETS PowerPrep PLUS 2",
    "ETS PowerPrep PLUS 3",
    "Manhattan Prep 6-Exam",
    "GregMat Full Practice Test",
    "Kaplan Full-Length Practice",
    "Princeton Review Practice Test",
    "Magoosh Practice Test",
  ],
  TOEFL: [
    "ETS TOEFL Official Practice Online (TPO)",
    "BestMyTest Full Mock",
    "TST Prep Mock Exam",
    "Magoosh TOEFL Practice",
    "Cambridge TOEFL Test",
  ],
  IELTS: [
    "Cambridge IELTS Official Practice",
    "British Council / IDP Practice Test",
    "IELTS Ready Premium Mock",
    "IELTS Online Tests (IOT)",
  ],
  GMAT: [
    "mba.com Official Practice Exam 1-2 (Free)",
    "mba.com Official Practice Exam 3-6",
    "Manhattan Prep CAT",
    "e-GMAT Sigma-X Mock",
    "Experts' Global CAT",
  ],
  GATE: [
    "Made Easy All India Test Series (AITS)",
    "ACE Academy Online Test Series",
    "Testbook Gate Live Mock",
    "Gate Academy Test Series",
    "Official GATE Previous Year Paper",
  ],
};

function getProgramExamRequirement(testType: string, testTitle: string | undefined, prog: any): {
  required: boolean;
  statusLabel?: string;
  minScore?: string;
} {
  const req = prog?.requirements;
  if (!req) return { required: false };

  const normType = (testType || "").trim().toUpperCase();
  const normTitle = (testTitle || "").trim().toUpperCase();

  if (normType === "GRE") {
    const r = req.gre_required;
    const isReq = r === "yes" || r === true;
    const isOpt = r === "maybe" || r === "optional";
    if (isReq) return { required: true, statusLabel: "Required" };
    if (isOpt) return { required: true, statusLabel: "Optional" };
    return { required: false };
  }

  if (normType === "TOEFL" || normType === "IELTS") {
    const r = req.toefl_required;
    const isReq = r === "yes" || r === true;
    const isOpt = r === "maybe" || r === "optional";
    const minScore = normType === "TOEFL" ? req.min_toefl_score : req.min_ielts_score;
    if (isReq || minScore) return { required: true, statusLabel: "Required", minScore };
    if (isOpt) return { required: true, statusLabel: "Optional" };
    return { required: false };
  }

  if (normType === "GMAT") {
    const r = req.gmat_required;
    const isReq = r === "yes" || r === true;
    const isOpt = r === "maybe" || r === "optional";
    const minScore = req.min_gmat_score;
    if (isReq || minScore) return { required: true, statusLabel: "Required", minScore };
    if (isOpt) return { required: true, statusLabel: "Optional" };
    return { required: false };
  }

  if (normType === "GATE") {
    const r = req.gate_required;
    const isReq = r === "yes" || r === true;
    const isOpt = r === "maybe" || r === "optional";
    const minScore = req.min_gate_score;
    if (isReq || minScore) return { required: true, statusLabel: "Required", minScore };
    if (isOpt) return { required: true, statusLabel: "Optional" };
    return { required: false };
  }

  // Check additional exams
  if (req.additional_exams && Array.isArray(req.additional_exams)) {
    const matched = req.additional_exams.find((ae: any) => {
      const examName = (ae.name || "").trim().toUpperCase();
      return examName === normType || (normTitle && examName === normTitle);
    });

    if (matched && matched.required !== "no") {
      const label = matched.required === "recommended" ? "Recommended" :
                    matched.required === "optional" || matched.required === "maybe" ? "Optional" : "Required";
      return { required: true, statusLabel: label, minScore: matched.min_score };
    }
  }

  return { required: false };
}

interface ParsedScores {
  total: number | null;
  verbal: number | null;
  quant: number | null;
  writing: number | null;
  reading: number | null;
  listening: number | null;
  speaking: number | null;
}

function parseSectionalScores(testType: string, actualScore: string, breakdown: string): ParsedScores {
  const norm = (testType || "").trim().toUpperCase();
  const text = `${actualScore || ""} ${breakdown || ""}`;

  if (norm === "GRE") {
    const vMatch = text.match(/(?:v|verbal)[\s:]*([0-9]{2,3})/i);
    const qMatch = text.match(/(?:q|quant|quantitative)[\s:]*([0-9]{2,3})/i);
    const wMatch = text.match(/(?:awa|writing|w)[\s:]*([0-9]+(?:\.[0-9]+)?)/i);
    return {
      total: parseFloat(actualScore) || null,
      verbal: vMatch ? parseInt(vMatch[1], 10) : null,
      quant: qMatch ? parseInt(qMatch[1], 10) : null,
      writing: wMatch ? parseFloat(wMatch[1]) : null,
      reading: null,
      listening: null,
      speaking: null,
    };
  }

  if (norm === "TOEFL") {
    const rMatch = text.match(/(?:r|reading)[\s:]*([0-9]{1,2})/i);
    const lMatch = text.match(/(?:l|listening)[\s:]*([0-9]{1,2})/i);
    const sMatch = text.match(/(?:s|speaking)[\s:]*([0-9]{1,2})/i);
    const wMatch = text.match(/(?:w|writing)[\s:]*([0-9]{1,2})/i);
    return {
      total: parseFloat(actualScore) || null,
      verbal: null,
      quant: null,
      writing: wMatch ? parseInt(wMatch[1], 10) : null,
      reading: rMatch ? parseInt(rMatch[1], 10) : null,
      listening: lMatch ? parseInt(lMatch[1], 10) : null,
      speaking: sMatch ? parseInt(sMatch[1], 10) : null,
    };
  }

  return {
    total: parseFloat(actualScore) || null,
    verbal: null,
    quant: null,
    writing: null,
    reading: null,
    listening: null,
    speaking: null,
  };
}

function evaluateTestCutoffs(
  test: any,
  programs: any[],
  localClearedOverrides?: Record<string, boolean>
) {
  const normType = (test.test_type || "").trim().toUpperCase();
  const studentScores = parseSectionalScores(test.test_type, test.actual_score || "", test.score_breakdown || "");
  const sentSet = new Set(test.score_sent_programs || []);

  const results = programs
    .map((prog) => {
      const isSent = sentSet.has(prog._id);

      // Cutoffs & clearance only apply to programs the test score is sent to
      if (!isSent) {
        return null;
      }

      const req = prog.requirements || {};
      const reqInfo = getProgramExamRequirement(test.test_type, test.title, prog);

      let isCleared = (test.cleared_programs || []).includes(prog._id);
      if (localClearedOverrides && localClearedOverrides[prog._id] !== undefined) {
        isCleared = localClearedOverrides[prog._id];
      }

      const checks: {
        label: string;
        studentValue: string;
        requiredCutoff: string;
        status: "met" | "warning" | "info";
      }[] = [];
      let hasWarning = false;
      let hasCutoffsStated = false;

      if (normType === "GRE") {
        if (req.min_gre_verbal) {
          hasCutoffsStated = true;
          const minV = parseInt(req.min_gre_verbal, 10);
          if (studentScores.verbal !== null && !isNaN(minV)) {
            const ok = studentScores.verbal >= minV;
            if (!ok) hasWarning = true;
            checks.push({
              label: "Verbal",
              studentValue: String(studentScores.verbal),
              requiredCutoff: req.min_gre_verbal,
              status: ok ? "met" : "warning",
            });
          } else {
            checks.push({
              label: "Verbal",
              studentValue: studentScores.verbal !== null ? String(studentScores.verbal) : "—",
              requiredCutoff: req.min_gre_verbal,
              status: "info",
            });
          }
        }

        if (req.min_gre_quant) {
          hasCutoffsStated = true;
          const minQ = parseInt(req.min_gre_quant, 10);
          if (studentScores.quant !== null && !isNaN(minQ)) {
            const ok = studentScores.quant >= minQ;
            if (!ok) hasWarning = true;
            checks.push({
              label: "Quant",
              studentValue: String(studentScores.quant),
              requiredCutoff: req.min_gre_quant,
              status: ok ? "met" : "warning",
            });
          } else {
            checks.push({
              label: "Quant",
              studentValue: studentScores.quant !== null ? String(studentScores.quant) : "—",
              requiredCutoff: req.min_gre_quant,
              status: "info",
            });
          }
        }

        if (req.min_gre_writing) {
          hasCutoffsStated = true;
          const minW = parseFloat(req.min_gre_writing);
          if (studentScores.writing !== null && !isNaN(minW)) {
            const ok = studentScores.writing >= minW;
            if (!ok) hasWarning = true;
            checks.push({
              label: "AWA",
              studentValue: String(studentScores.writing),
              requiredCutoff: req.min_gre_writing,
              status: ok ? "met" : "warning",
            });
          } else {
            checks.push({
              label: "AWA",
              studentValue: studentScores.writing !== null ? String(studentScores.writing) : "—",
              requiredCutoff: req.min_gre_writing,
              status: "info",
            });
          }
        }
      } else if (normType === "TOEFL") {
        if (req.min_toefl_score) {
          hasCutoffsStated = true;
          const minScore = parseFloat(req.min_toefl_score);
          if (studentScores.total !== null && !isNaN(minScore)) {
            const ok = studentScores.total >= minScore;
            if (!ok) hasWarning = true;
            checks.push({
              label: "TOEFL Total",
              studentValue: String(studentScores.total),
              requiredCutoff: req.min_toefl_score,
              status: ok ? "met" : "warning",
            });
          } else {
            checks.push({
              label: "TOEFL Total",
              studentValue: studentScores.total !== null ? String(studentScores.total) : "—",
              requiredCutoff: req.min_toefl_score,
              status: "info",
            });
          }
        }
      } else if (normType === "IELTS") {
        if (req.min_ielts_score) {
          hasCutoffsStated = true;
          const minScore = parseFloat(req.min_ielts_score);
          if (studentScores.total !== null && !isNaN(minScore)) {
            const ok = studentScores.total >= minScore;
            if (!ok) hasWarning = true;
            checks.push({
              label: "Overall Band",
              studentValue: String(studentScores.total),
              requiredCutoff: req.min_ielts_score,
              status: ok ? "met" : "warning",
            });
          } else {
            checks.push({
              label: "Overall Band",
              studentValue: studentScores.total !== null ? String(studentScores.total) : "—",
              requiredCutoff: req.min_ielts_score,
              status: "info",
            });
          }
        }
      } else if (normType === "GMAT") {
        if (req.min_gmat_score) {
          hasCutoffsStated = true;
          const minScore = parseFloat(req.min_gmat_score);
          if (studentScores.total !== null && !isNaN(minScore)) {
            const ok = studentScores.total >= minScore;
            if (!ok) hasWarning = true;
            checks.push({
              label: "GMAT Total",
              studentValue: String(studentScores.total),
              requiredCutoff: req.min_gmat_score,
              status: ok ? "met" : "warning",
            });
          }
        }
      } else if (normType === "GATE") {
        if (req.min_gate_score) {
          hasCutoffsStated = true;
          const minScore = parseFloat(req.min_gate_score);
          if (studentScores.total !== null && !isNaN(minScore)) {
            const ok = studentScores.total >= minScore;
            if (!ok) hasWarning = true;
            checks.push({
              label: "GATE Score",
              studentValue: String(studentScores.total),
              requiredCutoff: req.min_gate_score,
              status: ok ? "met" : "warning",
            });
          }
        }
      }

      if (checks.length === 0) {
        checks.push({
          label: reqInfo.statusLabel || "Exam Requirement",
          studentValue: test.actual_score ? `Score: ${test.actual_score}` : "Pending",
          requiredCutoff: "No explicit cutoff stated",
          status: test.actual_score ? "met" : "info",
        });
      }

      return {
        programId: prog._id as Id<"programs">,
        university: prog.university,
        programName: prog.program_name || prog.department,
        degreeType: prog.degree_type,
        statusLabel: reqInfo.statusLabel || "Required",
        isCleared,
        isScoreSent: isSent,
        hasCutoffsStated,
        overallStatus: hasWarning ? ("warning" as const) : ("met" as const),
        checks,
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);

  return results;
}

const CLEARED_STORAGE_KEY = "launchpad_cleared_test_programs";
const CLEARED_EVENT = "launchpad:cleared-tests-change";
const EMPTY_CLEARED_MAP: Record<string, Record<string, boolean>> = {};
let cachedClearedRaw: string | null = null;
let cachedClearedVal: Record<string, Record<string, boolean>> = EMPTY_CLEARED_MAP;

function subscribeClearedMap(onStoreChange: () => void) {
  const handler = () => onStoreChange();
  window.addEventListener("storage", handler);
  window.addEventListener(CLEARED_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(CLEARED_EVENT, handler);
  };
}

function getClearedMapSnapshot(): Record<string, Record<string, boolean>> {
  try {
    const raw = localStorage.getItem(CLEARED_STORAGE_KEY);
    if (!raw) {
      cachedClearedRaw = null;
      cachedClearedVal = EMPTY_CLEARED_MAP;
      return EMPTY_CLEARED_MAP;
    }
    if (raw === cachedClearedRaw) return cachedClearedVal;
    cachedClearedRaw = raw;
    cachedClearedVal = JSON.parse(raw);
    return cachedClearedVal;
  } catch {
    return EMPTY_CLEARED_MAP;
  }
}

export default function TestsHub() {
  const { toast, confirm } = useFeedback();
  const now = useNow();
  const tests = useWorkspaceQuery(api.testPreps.listAll);
  const matrixData = useWorkspaceQuery(api.testPreps.getTestRequirementsMatrix);
  const programs = useWorkspaceQuery(api.programs.listWithOrg);
  
  const saveTestPrep = useWorkspaceMutation(api.testPreps.saveTestPrep);
  const updateTestPrep = useWorkspaceMutation(api.testPreps.update);
  const removeTestPrep = useWorkspaceMutation(api.testPreps.remove);
  const toggleScoreSent = useWorkspaceMutation(api.testPreps.toggleScoreSent);
  const toggleProgramCleared = useWorkspaceMutation(api.testPreps.toggleProgramCleared);
  const completeTest = useWorkspaceMutation(api.testPreps.completeTest);
  const addPracticeEntry = useWorkspaceMutation(api.testPreps.addPracticeEntry);
  const removePracticeEntry = useWorkspaceMutation(api.testPreps.removePracticeEntry);

  const [completingTest, setCompletingTest] = useState<any | null>(null);
  const [expandedCutoffs, setExpandedCutoffs] = useState<Record<string, boolean>>({});
  const toggleCutoffs = (id: string) => setExpandedCutoffs(prev => ({ ...prev, [id]: !prev[id] }));

  const [selectedProgramToSend, setSelectedProgramToSend] = useState<Record<string, string>>({});
  const localClearedMap = useSyncExternalStore(
    subscribeClearedMap,
    getClearedMapSnapshot,
    () => EMPTY_CLEARED_MAP
  );

  const handleToggleLocalCleared = (testPrepId: string, programId: string, nextVal: boolean) => {
    const prev = getClearedMapSnapshot();
    const updatedForTest = { ...(prev[testPrepId] || {}), [programId]: nextVal };
    const next = { ...prev, [testPrepId]: updatedForTest };
    try {
      localStorage.setItem(CLEARED_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(CLEARED_EVENT));
    } catch {
      // ignore storage errors
    }
  };

  const [isTestDialogOpen, setIsTestDialogOpen] = useState(false);
  const [editingTestId, setEditingTestId] = useState<Id<"test_preps"> | null>(null);
  const [testForm, setTestForm] = useState<{
    test_type: string;
    custom_type: string;
    title: string;
    category: "general" | "language" | "business_management" | "engineering_technical" | "subject_specific" | "entrance_test" | "";
    status: "planned" | "registered" | "completed" | "";
    target_date: string;
    score_target: string;
    registration_date: string;
    registration_deadline: string;
    registration_number: string;
    test_center: string;
    portal_url: string;
    actual_score: string;
    score_breakdown: string;
    score_valid_until: string;
    notes: string;
  }>({
    test_type: "", custom_type: "", title: "", category: "", status: "planned", target_date: "", score_target: "",
    registration_date: "", registration_deadline: "", registration_number: "", test_center: "", portal_url: "",
    actual_score: "", score_breakdown: "", score_valid_until: "", notes: ""
  });

  const [isPracticeDialogOpen, setIsPracticeDialogOpen] = useState(false);
  const [activeTestForPractice, setActiveTestForPractice] = useState<Id<"test_preps"> | null>(null);
  const [practiceForm, setPracticeForm] = useState<{
    date: string;
    score: string;
    verbal: string;
    quant: string;
    writing: string;
    sections: string;
    source: string;
    notes: string;
  }>({
    date: "",
    score: "",
    verbal: "",
    quant: "",
    writing: "",
    sections: "",
    source: "",
    notes: "",
  });

  const [expandedPracticeLogs, setExpandedPracticeLogs] = useState<Record<string, boolean>>({});
  const [showMatrix, setShowMatrix] = useState(true);

  const togglePracticeLog = (id: string) => {
    setExpandedPracticeLogs(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleOpenAdd = (presetType?: string) => {
    setEditingTestId(null);
    setTestForm({
      test_type: presetType || "", custom_type: "", title: "", category: "", status: "planned", target_date: "", score_target: "",
      registration_date: "", registration_deadline: "", registration_number: "", test_center: "", portal_url: "",
      actual_score: "", score_breakdown: "", score_valid_until: "", notes: ""
    });
    setIsTestDialogOpen(true);
  };

  const handleOpenEdit = (test: any) => {
    setEditingTestId(test._id);
    const isPreset = PRESET_TESTS.includes(test.test_type);
    setTestForm({
      test_type: isPreset ? test.test_type : "Custom",
      custom_type: !isPreset ? test.test_type : "",
      title: test.title || "",
      category: test.category || "",
      status: test.status || "planned",
      target_date: toDateInputValue(test.target_date),
      score_target: test.score_target || "",
      registration_date: toDateInputValue(test.registration_date),
      registration_deadline: toDateInputValue(test.registration_deadline),
      registration_number: test.registration_number || "",
      test_center: test.test_center || "",
      portal_url: test.portal_url || "",
      actual_score: test.actual_score || "",
      score_breakdown: test.score_breakdown || "",
      score_valid_until: toDateInputValue(test.score_valid_until),
      notes: test.notes || "",
    });
    setIsTestDialogOpen(true);
  };

  const handleSaveTest = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalType = testForm.test_type === "Custom" ? testForm.custom_type : testForm.test_type;
    
    if (!finalType) {
      toast.error("Please specify a test type.");
      return;
    }

    const payload = {
      test_type: finalType,
      title: testForm.title || undefined,
      category: (testForm.category || undefined) as any,
      status: (testForm.status || "planned") as any,
      target_date: fromDateInputValue(testForm.target_date) ?? Date.now(),
      score_target: testForm.score_target,
      registration_date: fromDateInputValue(testForm.registration_date) ?? undefined,
      registration_deadline: fromDateInputValue(testForm.registration_deadline) ?? undefined,
      registration_number: testForm.registration_number || undefined,
      test_center: testForm.test_center || undefined,
      portal_url: testForm.portal_url || undefined,
      actual_score: testForm.actual_score || undefined,
      score_breakdown: testForm.score_breakdown || undefined,
      score_valid_until: fromDateInputValue(testForm.score_valid_until) ?? undefined,
      notes: testForm.notes || undefined,
    };

    if (editingTestId) {
      await updateTestPrep({ id: editingTestId, ...payload });
    } else {
      await saveTestPrep(payload);
    }
    
    setIsTestDialogOpen(false);
  };

  const handleDeleteTest = async (id: Id<"test_preps">) => {
    if (
      await confirm({
        title: "Delete this test?",
        confirmLabel: "Delete",
        destructive: true,
      })
    ) {
      await removeTestPrep({ id });
    }
  };

  const [sectionalHelper, setSectionalHelper] = useState<{
    s1: string;
    s2: string;
    s3: string;
    s4: string;
  }>({ s1: "", s2: "", s3: "", s4: "" });

  const handleOpenAddPractice = (testId: Id<"test_preps">) => {
    setActiveTestForPractice(testId);
    setSectionalHelper({ s1: "", s2: "", s3: "", s4: "" });
    setPracticeForm({
      date: toDateInputValue(Date.now()),
      score: "",
      verbal: "",
      quant: "",
      writing: "",
      sections: "",
      source: "",
      notes: "",
    });
    setIsPracticeDialogOpen(true);
  };

  const handleGreScoreChange = (field: 'verbal' | 'quant' | 'writing', val: string) => {
    setPracticeForm(prev => {
      const updated = { ...prev, [field]: val };
      if (field === 'verbal' || field === 'quant') {
        const v = parseInt(field === 'verbal' ? val : prev.verbal, 10);
        const q = parseInt(field === 'quant' ? val : prev.quant, 10);
        if (!isNaN(v) && !isNaN(q)) {
          updated.score = String(v + q);
        } else if (!isNaN(v)) {
          updated.score = String(v);
        } else if (!isNaN(q)) {
          updated.score = String(q);
        }
      }
      return updated;
    });
  };

  const handleToeflSectionChange = (field: 's1' | 's2' | 's3' | 's4', val: string) => {
    const nextHelper = { ...sectionalHelper, [field]: val };
    setSectionalHelper(nextHelper);
    const r = parseInt(nextHelper.s1, 10) || 0;
    const l = parseInt(nextHelper.s2, 10) || 0;
    const s = parseInt(nextHelper.s3, 10) || 0;
    const w = parseInt(nextHelper.s4, 10) || 0;
    const hasAny = nextHelper.s1 !== "" || nextHelper.s2 !== "" || nextHelper.s3 !== "" || nextHelper.s4 !== "";
    setPracticeForm(prev => ({
      ...prev,
      score: hasAny ? String(r + l + s + w) : prev.score,
      writing: nextHelper.s4,
      sections: `R: ${nextHelper.s1 || "-"} | L: ${nextHelper.s2 || "-"} | S: ${nextHelper.s3 || "-"} | W: ${nextHelper.s4 || "-"}`,
    }));
  };

  const handleIeltsSectionChange = (field: 's1' | 's2' | 's3' | 's4', val: string) => {
    const nextHelper = { ...sectionalHelper, [field]: val };
    setSectionalHelper(nextHelper);
    const numbers = [nextHelper.s1, nextHelper.s2, nextHelper.s3, nextHelper.s4]
      .map(v => parseFloat(v))
      .filter(n => !isNaN(n));
    let bandScore = practiceForm.score;
    if (numbers.length > 0) {
      const avg = numbers.reduce((a, b) => a + b, 0) / numbers.length;
      bandScore = (Math.round(avg * 2) / 2).toFixed(1);
    }
    setPracticeForm(prev => ({
      ...prev,
      score: bandScore,
      writing: nextHelper.s3,
      sections: `L: ${nextHelper.s1 || "-"} | R: ${nextHelper.s2 || "-"} | W: ${nextHelper.s3 || "-"} | S: ${nextHelper.s4 || "-"}`,
    }));
  };

  const handleGmatSectionChange = (field: 's1' | 's2' | 's3', val: string) => {
    const nextHelper = { ...sectionalHelper, [field]: val };
    setSectionalHelper(nextHelper);
    setPracticeForm(prev => ({
      ...prev,
      quant: nextHelper.s1,
      verbal: nextHelper.s2,
      sections: `Q: ${nextHelper.s1 || "-"} | V: ${nextHelper.s2 || "-"} | DI: ${nextHelper.s3 || "-"}`,
    }));
  };

  const handleGateSectionChange = (field: 's1' | 's2' | 's3', val: string) => {
    const nextHelper = { ...sectionalHelper, [field]: val };
    setSectionalHelper(nextHelper);
    setPracticeForm(prev => ({
      ...prev,
      score: nextHelper.s2 || nextHelper.s1 || prev.score,
      sections: `Marks: ${nextHelper.s1 || "-"} / 100${nextHelper.s3 ? ` | AIR: ${nextHelper.s3}` : ""}`,
    }));
  };

  const handleSavePractice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTestForPractice || !practiceForm.date || !practiceForm.score) return;
    
    await addPracticeEntry({
      testPrepId: activeTestForPractice,
      date: fromDateInputValue(practiceForm.date) ?? Date.now(),
      score: practiceForm.score,
      verbal: practiceForm.verbal || undefined,
      quant: practiceForm.quant || undefined,
      writing: practiceForm.writing || undefined,
      sections: practiceForm.sections || undefined,
      source: practiceForm.source || undefined,
      notes: practiceForm.notes || undefined,
    });
    
    setIsPracticeDialogOpen(false);
  };

  const handleDeletePractice = async (testId: Id<"test_preps">, index: number) => {
    if (
      await confirm({
        title: "Delete this practice entry?",
        confirmLabel: "Delete",
        destructive: true,
      })
    ) {
      await removePracticeEntry({ testPrepId: testId, entryIndex: index });
    }
  };

  const getStatusBadge = (status?: string) => {
    switch (status) {
      case 'completed':
        return <span className="px-2 py-0.5 rounded-md text-xs font-medium border bg-green-500/10 text-green-500 border-green-500/20 flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Completed</span>;
      case 'registered':
        return <span className="px-2 py-0.5 rounded-md text-xs font-medium border bg-blue-500/10 text-blue-500 border-blue-500/20 flex items-center gap-1"><Calendar className="w-3 h-3" /> Registered</span>;
      case 'planned':
      default:
        return <span className="px-2 py-0.5 rounded-md text-xs font-medium border bg-yellow-500/10 text-yellow-500 border-yellow-500/20 flex items-center gap-1"><Clock className="w-3 h-3" /> Planned</span>;
    }
  };

  // KPIs
  const trackedCount = tests?.length || 0;
  const upcomingCount = tests?.filter(t => t.status === 'registered' && t.target_date > now).length || 0;
  const completedCount = tests?.filter(t => t.status === 'completed').length || 0;
  const totalMocksCount = tests?.reduce((acc, t) => acc + (t.practice_log?.length || 0), 0) || 0;

  const existingTestTypes = tests?.map(t => t.test_type) || [];
  const missingPresets = PRESET_TESTS.filter(pt => !existingTestTypes.includes(pt));

  if (tests === undefined || programs === undefined) {
    return <div className="p-8 text-center animate-pulse">Loading tests...</div>;
  }

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-background text-foreground">
      <header className="flex-none border-b border-border/50 bg-card px-4 md:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link href="/academia" className="p-2 hover:bg-secondary/80 rounded-full transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-xl font-bold tracking-tight">LAUNCHPAD</h1>
            <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <ClipboardCheck className="w-4 h-4 text-academia" />
              <span>Standardized Tests & Examinations</span>
            </div>
          </div>
        </div>
        
        <div className="flex items-center gap-3 overflow-x-auto pb-2 sm:pb-0 hide-scrollbar">
          <Link href="/academia/scholarships">
            <Button variant="outline" size="sm" className="whitespace-nowrap">Scholarships</Button>
          </Link>
          <Link href="/academia/recommenders">
            <Button variant="outline" size="sm" className="whitespace-nowrap">Recommenders</Button>
          </Link>
          <Link href="/academia/shortlist">
            <Button variant="outline" size="sm" className="whitespace-nowrap">Program Shortlist</Button>
          </Link>
          <Button onClick={() => handleOpenAdd()} size="sm" className="bg-academia hover:bg-academia/90 text-white whitespace-nowrap">
            <Plus className="w-4 h-4 mr-2" />
            Add Examination
          </Button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-4 md:p-6">
        {/* KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <div className="bg-card border border-border/50 rounded-xl p-4 flex flex-col">
            <div className="flex items-center gap-2 text-muted-foreground mb-2">
              <ClipboardCheck className="w-4 h-4" />
              <span className="text-sm font-medium">Tests Tracked</span>
            </div>
            <div className="text-3xl font-bold text-foreground">{trackedCount}</div>
          </div>
          <div className="bg-card border border-border/50 rounded-xl p-4 flex flex-col">
            <div className="flex items-center gap-2 text-muted-foreground mb-2">
              <Calendar className="w-4 h-4" />
              <span className="text-sm font-medium">Upcoming</span>
            </div>
            <div className="text-3xl font-bold text-blue-500">{upcomingCount}</div>
          </div>
          <div className="bg-card border border-border/50 rounded-xl p-4 flex flex-col">
            <div className="flex items-center gap-2 text-muted-foreground mb-2">
              <CheckCircle2 className="w-4 h-4" />
              <span className="text-sm font-medium">Completed</span>
            </div>
            <div className="text-3xl font-bold text-green-500">{completedCount}</div>
          </div>
          <div className="bg-card border border-border/50 rounded-xl p-4 flex flex-col">
            <div className="flex items-center gap-2 text-muted-foreground mb-2">
              <Activity className="w-4 h-4 text-academia" />
              <span className="text-sm font-medium">Practice Mocks</span>
            </div>
            <div className="text-3xl font-bold text-academia">{totalMocksCount}</div>
          </div>
        </div>

        {/* Quick Add Bar */}
        {missingPresets.length > 0 && (
          <div className="mb-6 flex flex-wrap gap-2">
            <span className="text-sm text-muted-foreground flex items-center mr-2">Quick Add:</span>
            {missingPresets.map(preset => (
              <Button key={preset} variant="outline" size="sm" onClick={() => handleOpenAdd(preset)} className="h-8 rounded-full">
                <Plus className="w-3 h-3 mr-1" />
                {preset}
              </Button>
            ))}
          </div>
        )}

        {/* Tracked Tests Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
          {tests.map(test => {
            const daysToTarget = Math.ceil((test.target_date - now) / (1000 * 60 * 60 * 24));
            
            // Practice log metrics & sorting
            const practiceLogs = test.practice_log || [];
            const logsWithOriginalIndex = practiceLogs.map((log, origIndex) => ({ log, origIndex }));
            const sortedLogsWithIndex = [...logsWithOriginalIndex].sort((a, b) => b.log.date - a.log.date);
            const chronoWithOrig = [...logsWithOriginalIndex].sort((a, b) => a.log.date - b.log.date);

            const deltasByOrigIndex: Record<number, number | null> = {};
            chronoWithOrig.forEach((item, idx) => {
              if (idx === 0) {
                deltasByOrigIndex[item.origIndex] = null;
              } else {
                const currNum = parseFloat(item.log.practice_score);
                const prevNum = parseFloat(chronoWithOrig[idx - 1].log.practice_score);
                if (!isNaN(currNum) && !isNaN(prevNum)) {
                  deltasByOrigIndex[item.origIndex] = currNum - prevNum;
                } else {
                  deltasByOrigIndex[item.origIndex] = null;
                }
              }
            });

            const parsedScores = practiceLogs.map(l => parseFloat(l.practice_score)).filter(n => !isNaN(n));
            const bestScoreNum = parsedScores.length > 0 ? Math.max(...parsedScores) : null;
            const targetNum = parseFloat(test.score_target);
            const hasTargetNum = !isNaN(targetNum);
            const diffToTarget = (bestScoreNum !== null && hasTargetNum) ? (bestScoreNum - targetNum) : null;

            let latestTrend: number | null = null;
            if (chronoWithOrig.length >= 2) {
              const latestNum = parseFloat(chronoWithOrig[chronoWithOrig.length - 1].log.practice_score);
              const prevNum = parseFloat(chronoWithOrig[chronoWithOrig.length - 2].log.practice_score);
              if (!isNaN(latestNum) && !isNaN(prevNum)) {
                latestTrend = latestNum - prevNum;
              }
            }

            let progressPercent = 0;
            if (bestScoreNum !== null && hasTargetNum) {
              const norm = (test.test_type || "").trim().toUpperCase();
              if (norm === "GRE") {
                const base = 260;
                progressPercent = Math.min(100, Math.max(5, Math.round(((bestScoreNum - base) / Math.max(1, targetNum - base)) * 100)));
              } else if (norm === "GMAT") {
                const base = 200;
                progressPercent = Math.min(100, Math.max(5, Math.round(((bestScoreNum - base) / Math.max(1, targetNum - base)) * 100)));
              } else {
                progressPercent = Math.min(100, Math.max(5, Math.round((bestScoreNum / targetNum) * 100)));
              }
            }
            
            return (
              <div key={test._id} className="bg-card border border-border/50 rounded-xl overflow-hidden flex flex-col">
                <div className="p-4 border-b border-border/50 flex justify-between items-start">
                  <div>
                    <h3 className="font-bold text-lg">{test.test_type}</h3>
                    {test.title && <p className="text-sm text-muted-foreground">{test.title}</p>}
                    {test.category && (
                      <span className="inline-block px-2 py-0.5 mt-1 rounded bg-secondary text-xs text-secondary-foreground capitalize">
                        {test.category.replace('_', ' ')}
                      </span>
                    )}
                  </div>
                  {getStatusBadge(test.status)}
                </div>

                <div className="p-4 flex-1 space-y-4 text-sm">
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground flex items-center gap-1.5"><Calendar className="w-4 h-4"/> Target Date</span>
                    <span className="font-medium flex items-center gap-2">
                      {new Date(test.target_date).toLocaleDateString()}
                      {daysToTarget > 0 ? (
                        <span className="text-xs bg-secondary px-1.5 py-0.5 rounded">in {daysToTarget}d</span>
                      ) : (
                        <span className="text-xs bg-secondary px-1.5 py-0.5 rounded">{Math.abs(daysToTarget)}d ago</span>
                      )}
                    </span>
                  </div>
                  
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground flex items-center gap-1.5"><Target className="w-4 h-4"/> Score Target</span>
                    <span className="font-medium">{test.score_target}</span>
                  </div>

                  {/* Official Score or Complete Button */}
                  {test.status === "completed" || test.actual_score ? (
                    <div className="bg-emerald-500/10 border border-emerald-500/25 rounded-xl p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <Award className="w-4 h-4 text-emerald-500" />
                          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                            Official Exam Score
                          </span>
                        </div>
                        <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                          {test.actual_score}
                        </span>
                      </div>

                      {test.score_breakdown && (
                        <div className="text-xs font-mono text-muted-foreground bg-background/60 p-1.5 rounded border border-border/40">
                          {test.score_breakdown}
                        </div>
                      )}

                      {test.score_valid_until && (
                        <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                          <Calendar className="w-3 h-3" /> Valid until: {formatDate(test.score_valid_until)}
                        </div>
                      )}

                      <div className="flex items-center gap-2 pt-1 border-t border-emerald-500/20 text-xs">
                        <button
                          type="button"
                          onClick={() => setCompletingTest(test)}
                          className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                        >
                          Update Official Score
                        </button>
                        <span className="text-muted-foreground/50">•</span>
                        <button
                          type="button"
                          onClick={() => updateTestPrep({ id: test._id, status: "planned" })}
                          className="text-muted-foreground hover:text-foreground transition-colors"
                        >
                          Reopen / Plan Again
                        </button>
                      </div>
                    </div>
                  ) : (
                    <Button
                      size="sm"
                      onClick={() => setCompletingTest(test)}
                      className="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs py-2 h-auto"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Complete Exam & Record Official Score</span>
                    </Button>
                  )}

                  {(test.registration_number || test.test_center) && (
                    <div className="pt-2 border-t border-border/50 space-y-2">
                      {test.registration_number && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Reg No.</span>
                          <span className="font-mono text-xs">{test.registration_number}</span>
                        </div>
                      )}
                      {test.test_center && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Center</span>
                          <span className="text-right max-w-[200px] truncate" title={test.test_center}>{test.test_center}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {toSafeExternalUrl(test.portal_url) && (
                    <a href={toSafeExternalUrl(test.portal_url)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-blue-500 hover:underline">
                      <ExternalLink className="w-3.5 h-3.5" /> Portal Link
                    </a>
                  )}

                  {/* Practice Log Section */}
                  <div className="pt-3 border-t border-border/50">
                    <div className="flex items-center justify-between mb-2">
                      <button 
                        type="button"
                        onClick={() => togglePracticeLog(test._id)}
                        className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
                      >
                        <Activity className="w-3.5 h-3.5 text-academia"/> 
                        <span>Practice Mocks ({practiceLogs.length})</span>
                        {expandedPracticeLogs[test._id] ? <ChevronUp className="w-3.5 h-3.5"/> : <ChevronDown className="w-3.5 h-3.5"/>}
                      </button>
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        className="h-6 px-2 text-xs text-academia hover:text-academia hover:bg-academia/10"
                        onClick={() => handleOpenAddPractice(test._id)}
                      >
                        <Plus className="w-3 h-3 mr-1" /> Log Mock
                      </Button>
                    </div>

                    {/* Mock Performance Banner if logs exist */}
                    {practiceLogs.length > 0 && (
                      <div className="bg-secondary/40 border border-border/40 rounded-lg p-2.5 mb-2.5">
                        <div className="flex items-center justify-between text-xs mb-1.5 flex-wrap gap-1">
                          <div className="flex items-center gap-1.5">
                            <Award className="w-3.5 h-3.5 text-amber-500" />
                            <span className="text-muted-foreground">Best:</span>
                            <span className="font-bold text-foreground">
                              {bestScoreNum !== null ? bestScoreNum : practiceLogs[practiceLogs.length - 1].practice_score}
                            </span>
                            {diffToTarget !== null && (
                              <span className={cn(
                                "text-[10px] px-1.5 py-0.5 rounded font-medium",
                                diffToTarget >= 0 ? "bg-emerald-500/10 text-emerald-500" : "bg-muted text-muted-foreground"
                              )}>
                                {diffToTarget >= 0 ? `🎯 Met (+${diffToTarget})` : `${diffToTarget} to target`}
                              </span>
                            )}
                          </div>
                          {latestTrend !== null && (
                            <div className={cn(
                              "flex items-center gap-0.5 text-[11px] font-semibold",
                              latestTrend > 0 ? "text-emerald-500" : latestTrend < 0 ? "text-amber-500" : "text-muted-foreground"
                            )}>
                              {latestTrend > 0 ? <TrendingUp className="w-3 h-3" /> : latestTrend < 0 ? <TrendingDown className="w-3 h-3" /> : null}
                              <span>{latestTrend > 0 ? `+${latestTrend}` : latestTrend} pts</span>
                            </div>
                          )}
                        </div>

                        {hasTargetNum && bestScoreNum !== null && (
                          <div className="space-y-1">
                            <div className="h-1.5 w-full bg-secondary rounded-full overflow-hidden">
                              <div 
                                className="h-full bg-gradient-to-r from-academia to-indigo-500 rounded-full transition-all duration-500"
                                style={{ width: `${progressPercent}%` }}
                              />
                            </div>
                            <div className="flex justify-between text-[10px] text-muted-foreground">
                              <span>Target: {test.score_target}</span>
                              <span>{progressPercent}% achieved</span>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {expandedPracticeLogs[test._id] && (
                      <div className="space-y-2 mt-1">
                        {sortedLogsWithIndex.length > 0 ? (
                          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                            {sortedLogsWithIndex.map(({ log, origIndex }) => {
                              const num = parseFloat(log.practice_score);
                              const isBest = !isNaN(num) && bestScoreNum !== null && num === bestScoreNum;
                              const delta = deltasByOrigIndex[origIndex];

                              return (
                                <div key={origIndex} className="bg-secondary/50 border border-border/30 p-2.5 rounded-lg text-xs group hover:border-border/80 transition-colors">
                                  <div className="flex justify-between items-start mb-1">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="font-semibold text-foreground">{new Date(log.date).toLocaleDateString()}</span>
                                      {log.source && (
                                        <span className="px-1.5 py-0.5 rounded bg-background/80 text-[10px] font-medium border border-border/50 text-muted-foreground">
                                          {log.source}
                                        </span>
                                      )}
                                      {isBest && (
                                        <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-500 font-semibold text-[10px] border border-amber-500/20 flex items-center gap-0.5">
                                          <Award className="w-2.5 h-2.5" /> Best
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                      <span className="font-bold text-sm text-foreground">{log.practice_score}</span>
                                      {delta !== null && delta !== undefined && (
                                        <span className={cn(
                                          "text-[10px] font-semibold px-1 py-0.2 rounded",
                                          delta > 0 ? "text-emerald-500 bg-emerald-500/10" : delta < 0 ? "text-amber-500 bg-amber-500/10" : "text-muted-foreground"
                                        )}>
                                          {delta > 0 ? `+${delta}` : delta}
                                        </span>
                                      )}
                                      <button 
                                        onClick={() => handleDeletePractice(test._id, origIndex)} 
                                        className="text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity p-0.5 rounded"
                                        title="Delete entry"
                                      >
                                        <Trash2 className="w-3.5 h-3.5"/>
                                      </button>
                                    </div>
                                  </div>

                                  {/* Section breakdown pills */}
                                  {(log.verbal || log.quant || log.writing || log.sections) && (
                                    <div className="flex items-center gap-1.5 flex-wrap mt-1.5 pt-1.5 border-t border-border/30">
                                      {log.verbal && (
                                        <span className="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-500 font-medium text-[10px]">
                                          V: {log.verbal}
                                        </span>
                                      )}
                                      {log.quant && (
                                        <span className="px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-500 font-medium text-[10px]">
                                          Q: {log.quant}
                                        </span>
                                      )}
                                      {log.writing && (
                                        <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-500 font-medium text-[10px]">
                                          {test.test_type === "GRE" ? "AWA" : "Writing"}: {log.writing}
                                        </span>
                                      )}
                                      {log.sections && (
                                        <span className="px-1.5 py-0.5 rounded bg-secondary text-foreground text-[10px] font-mono">
                                          {log.sections}
                                        </span>
                                      )}
                                    </div>
                                  )}

                                  {log.notes && (
                                    <p className="text-[11px] text-muted-foreground mt-1.5 italic bg-background/40 p-1.5 rounded">
                                      "{log.notes}"
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-xs text-muted-foreground italic py-1">No practice scores logged yet.</p>
                        )}
                        <Button variant="outline" size="sm" className="w-full text-xs h-7 mt-2" onClick={() => handleOpenAddPractice(test._id)}>
                          <Plus className="w-3 h-3 mr-1" /> Add Practice Score
                        </Button>
                      </div>
                    )}
                  </div>
                  
                  {/* Cutoff Evaluation & Requirement Clearance */}
                  {programs && (() => {
                    const evaluations = evaluateTestCutoffs(test, programs, localClearedMap[test._id]);
                    const clearedCount = evaluations.filter((e) => e.isCleared).length;
                    const isExpanded =
                      expandedCutoffs[test._id] !== undefined
                        ? expandedCutoffs[test._id]
                        : true;

                    const unsentPrograms = programs.filter(
                      (p) => !(test.score_sent_programs || []).includes(p._id)
                    );

                    return (
                      <div className="pt-3 border-t border-border/50 space-y-3">
                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => toggleCutoffs(test._id)}
                            className="flex items-center gap-1.5 text-xs font-semibold text-foreground hover:text-academia transition-colors"
                          >
                            <Target className="w-3.5 h-3.5 text-academia" />
                            <span>Cutoffs & Clearance ({clearedCount}/{evaluations.length} Set Off)</span>
                            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                          <span
                            className={cn(
                              "text-[10px] px-2 py-0.5 rounded font-semibold",
                              clearedCount === evaluations.length && evaluations.length > 0
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                                : "bg-secondary text-muted-foreground"
                            )}
                          >
                            {evaluations.length === 0
                              ? "0 scores sent"
                              : clearedCount === evaluations.length
                              ? "All Cutoffs Cleared"
                              : `${clearedCount} / ${evaluations.length} Set Off`}
                          </span>
                        </div>

                        {/* Progress bar */}
                        {evaluations.length > 0 && (
                          <div className="h-1.5 w-full bg-secondary rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                              style={{ width: `${Math.round((clearedCount / evaluations.length) * 100)}%` }}
                            />
                          </div>
                        )}

                        {isExpanded && (
                          <div className="space-y-3">
                            {/* Send Score to Program Selector */}
                            <div className="p-2.5 rounded-lg border border-dashed border-border/80 bg-secondary/15 space-y-2">
                              <div className="flex items-center justify-between text-xs font-medium text-foreground">
                                <span className="flex items-center gap-1.5">
                                  <Send className="w-3.5 h-3.5 text-academia" />
                                  <span>Send Score & Track Cutoffs</span>
                                </span>
                                <span className="text-[11px] text-muted-foreground">
                                  {evaluations.length} sent
                                </span>
                              </div>

                              <div className="flex items-center gap-2">
                                <select
                                  className="flex-1 h-8 rounded-md border border-input bg-background px-2.5 py-1 text-xs text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                                  value={selectedProgramToSend[test._id] || ""}
                                  onChange={(e) =>
                                    setSelectedProgramToSend((prev) => ({
                                      ...prev,
                                      [test._id]: e.target.value,
                                    }))
                                  }
                                >
                                  <option value="">Select shortlisted program to send score...</option>
                                  {unsentPrograms.map((p) => {
                                    const reqInfo = getProgramExamRequirement(test.test_type, test.title, p);
                                    const suffix = reqInfo.required ? ` (${reqInfo.statusLabel})` : "";
                                    return (
                                      <option key={p._id} value={p._id}>
                                        {p.university} — {p.program_name || p.department}{suffix}
                                      </option>
                                    );
                                  })}
                                </select>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 text-xs font-semibold shrink-0 px-2.5 hover:bg-academia hover:text-white transition-colors"
                                  disabled={!selectedProgramToSend[test._id]}
                                  onClick={async () => {
                                    const progId = selectedProgramToSend[test._id];
                                    if (!progId) return;
                                    try {
                                      await toggleScoreSent({
                                        testPrepId: test._id,
                                        programId: progId as Id<"programs">,
                                      });
                                      setSelectedProgramToSend((prev) => ({ ...prev, [test._id]: "" }));
                                    } catch (err: any) {
                                      toast.error("Failed to send score to program: " + err.message);
                                    }
                                  }}
                                >
                                  <Plus className="w-3.5 h-3.5 mr-1" /> Send Score
                                </Button>
                              </div>
                              <p className="text-[10.5px] text-muted-foreground leading-tight">
                                Only programs you send scores to are evaluated for cutoffs and requirement clearance.
                              </p>
                            </div>

                            {/* Evaluated Programs List */}
                            {evaluations.length === 0 ? (
                              <div className="text-center py-4 px-3 rounded-lg border border-border/40 bg-secondary/10">
                                <p className="text-xs text-muted-foreground italic">
                                  No test scores sent to programs yet.
                                </p>
                                <p className="text-[11px] text-muted-foreground/80 mt-1">
                                  Choose a shortlisted program above to send your score and evaluate sectional cutoffs.
                                </p>
                              </div>
                            ) : (
                              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                                {evaluations.map((ev) => (
                                  <div
                                    key={ev.programId}
                                    className="p-2.5 rounded-lg border border-border/60 bg-secondary/20 hover:bg-secondary/35 transition-colors text-xs space-y-2"
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        <div className="font-semibold text-foreground truncate">{ev.university}</div>
                                        <div className="text-[11px] text-muted-foreground truncate">
                                          {ev.programName} ({ev.degreeType})
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <span
                                          className={cn(
                                            "text-[10px] px-1.5 py-0.5 rounded font-medium",
                                            ev.statusLabel === "Required"
                                              ? "bg-rose-500/10 text-rose-500 border border-rose-500/20"
                                              : ev.statusLabel === "Recommended"
                                              ? "bg-amber-500/10 text-amber-500 border border-amber-500/20"
                                              : "bg-secondary text-muted-foreground border border-border/50"
                                          )}
                                        >
                                          {ev.statusLabel}
                                        </span>
                                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 font-medium">
                                          Score Sent
                                        </span>
                                      </div>
                                    </div>

                                    {/* Detailed cutoff check pills */}
                                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                                      {ev.checks.map((c, i) => (
                                        <span
                                          key={i}
                                          className={cn(
                                            "px-2 py-0.5 rounded font-mono text-[10.5px] border flex items-center gap-1",
                                            c.status === "met"
                                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                                              : c.status === "warning"
                                              ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20 font-semibold"
                                              : "bg-secondary text-muted-foreground border-border/40"
                                          )}
                                        >
                                          {c.status === "met" ? "✓" : c.status === "warning" ? "⚠️" : "•"} {c.label}:{" "}
                                          {c.studentValue} (min {c.requiredCutoff})
                                        </span>
                                      ))}
                                    </div>

                                    {/* Actions: Set Off & Unsend Score */}
                                    <div className="pt-2 border-t border-border/40 flex items-center justify-between gap-2 flex-wrap">
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          handleToggleLocalCleared(test._id, ev.programId, !ev.isCleared);
                                          try {
                                            await toggleProgramCleared({ testPrepId: test._id, programId: ev.programId });
                                          } catch (err: any) {
                                            console.warn("Convex toggleProgramCleared not yet synced; saved locally:", err?.message);
                                          }
                                        }}
                                        className={cn(
                                          "px-2.5 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-[0.98]",
                                          ev.isCleared
                                            ? "bg-emerald-600 text-white shadow-xs"
                                            : "bg-secondary text-muted-foreground hover:text-foreground hover:bg-secondary/80 border border-border/60"
                                        )}
                                        title={
                                          ev.isCleared
                                            ? "Requirement is set off. Click to undo."
                                            : "Click to set off and clear this testing requirement for this program."
                                        }
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        <span>{ev.isCleared ? "Requirement Set Off" : "Set Off Requirement"}</span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={async () => {
                                          try {
                                            await toggleScoreSent({ testPrepId: test._id, programId: ev.programId });
                                          } catch (err: any) {
                                            toast.error("Failed to unsend score: " + err.message);
                                          }
                                        }}
                                        className="text-[11px] text-muted-foreground hover:text-rose-500 hover:underline transition-colors flex items-center gap-1"
                                        title="Unsend score to remove this program from cutoffs tracking"
                                      >
                                        <span>Unsend Score</span>
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {test.notes && (
                    <div className="text-xs bg-secondary/50 p-2 rounded-md border border-border/30">
                      <p className="whitespace-pre-wrap">{test.notes}</p>
                    </div>
                  )}
                </div>

                <div className="flex border-t border-border/50 bg-secondary/20">
                  <button 
                    onClick={() => handleOpenEdit(test)}
                    className="flex-1 py-2.5 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-colors flex items-center justify-center gap-1.5 border-r border-border/50"
                  >
                    <Pencil className="w-4 h-4" /> Edit
                  </button>
                  <button 
                    onClick={() => handleDeleteTest(test._id)}
                    className="flex-1 py-2.5 text-sm font-medium text-destructive hover:bg-destructive/10 transition-colors flex items-center justify-center gap-1.5"
                  >
                    <Trash2 className="w-4 h-4" /> Delete
                  </button>
                </div>
              </div>
            );
          })}
          
          {tests.length === 0 && (
            <div className="col-span-full py-12 text-center bg-card border border-border/50 rounded-xl border-dashed">
              <ClipboardCheck className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
              <h3 className="text-lg font-medium mb-1">No Tests Tracked</h3>
              <p className="text-muted-foreground text-sm mb-4">Keep track of your standardized tests and examinations.</p>
              <Button onClick={() => handleOpenAdd()} className="bg-academia hover:bg-academia/90 text-white">
                <Plus className="w-4 h-4 mr-2" /> Add Your First Test
              </Button>
            </div>
          )}
        </div>

        {/* Requirements Matrix Section */}
        {matrixData && matrixData.matrix.length > 0 && (
          <div className="mt-8 border-t border-border/50 pt-6">
            <Button variant="ghost" className="w-full flex justify-between items-center font-semibold text-lg" onClick={() => setShowMatrix(!showMatrix)}>
              <span className="flex items-center gap-2"><FileText className="w-5 h-5 text-academia"/> Requirements Matrix</span>
              {showMatrix ? <ChevronUp className="w-5 h-5"/> : <ChevronDown className="w-5 h-5"/>}
            </Button>
            
            {showMatrix && (
              <div className="mt-4 overflow-x-auto border border-border/50 rounded-xl space-y-2">
                <div className="p-3 bg-secondary/30 text-xs text-muted-foreground border-b border-border/40 flex items-center justify-between">
                  <span>Click any cell to toggle sending official scores. Cutoffs & clearance will only track programs marked <strong>Sent</strong>.</span>
                  <span className="text-[11px] font-medium text-foreground">{matrixData.matrix.length} Programs</span>
                </div>
                <table className="w-full text-sm text-left">
                  <thead className="bg-secondary/50 border-b border-border/50 text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 font-medium">Program</th>
                      {matrixData.testPreps.map(tp => (
                        <th key={tp._id} className="px-4 py-3 font-medium text-center">{tp.test_type}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {matrixData.matrix.map((row: any) => (
                      <tr key={row.programId} className="hover:bg-secondary/20 transition-colors">
                        <td className="px-4 py-3 font-medium">
                          {row.university} <span className="text-muted-foreground font-normal ml-1">({row.programName})</span>
                        </td>
                        {matrixData.testPreps.map(tp => {
                          const isSent = tp.score_sent_programs?.includes(row.programId);
                          const prog = programs?.find(p => p._id === row.programId);
                          const reqInfo = getProgramExamRequirement(tp.test_type, tp.title, prog);
                          return (
                            <td key={tp._id} className="px-4 py-3 text-center">
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await toggleScoreSent({ testPrepId: tp._id, programId: row.programId });
                                  } catch (err: any) {
                                    toast.error("Failed to toggle score sent: " + err.message);
                                  }
                                }}
                                className="group cursor-pointer inline-flex items-center justify-center transition-transform active:scale-95"
                                title={isSent ? "Score sent. Click to unsend." : "Click to send score and track sectional cutoffs."}
                              >
                                {isSent ? (
                                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/25 px-2 py-0.5 rounded text-xs font-semibold transition-colors">
                                    <CheckCircle2 className="w-3 h-3"/> Sent
                                  </span>
                                ) : reqInfo.required ? (
                                  <span className={cn(
                                    "inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium border transition-colors hover:ring-1 hover:ring-academia",
                                    reqInfo.statusLabel === "Required" 
                                      ? "text-rose-500 bg-rose-500/10 border-rose-500/20 hover:bg-rose-500/20" 
                                      : "text-amber-500 bg-amber-500/10 border-amber-500/20 hover:bg-amber-500/20"
                                  )}>
                                    <Circle className="w-3 h-3"/> {reqInfo.statusLabel}
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground/30 hover:text-foreground text-xs hover:bg-secondary/60 px-2 py-0.5 rounded transition-colors">
                                    —
                                  </span>
                                )}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Add/Edit Dialog */}
      <Dialog open={isTestDialogOpen} onClose={() => setIsTestDialogOpen(false)} title={editingTestId ? "Edit Examination" : "Add Examination"} className="sm:max-w-[600px]">
        <form onSubmit={handleSaveTest} className="space-y-4 mt-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Test Type *</label>
              <select
                value={testForm.test_type}
                onChange={e => setTestForm({...testForm, test_type: e.target.value})}
                required
                className="flex h-9 w-full rounded-md border border-input bg-secondary/50 px-3 py-1 text-sm shadow-sm transition-colors mt-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="" disabled>Select a test...</option>
                {PRESET_TESTS.map(t => <option key={t} value={t}>{t}</option>)}
                <option value="Custom">Custom / Other</option>
              </select>
            </div>
            
            {testForm.test_type === "Custom" && (
              <div className="space-y-2">
                <label className="text-sm font-medium">Custom Test Name *</label>
                <Input required value={testForm.custom_type || ""} onChange={e => setTestForm({...testForm, custom_type: e.target.value})} placeholder="e.g. LSAT" />
              </div>
            )}
            {testForm.test_type !== "Custom" && (
              <div className="space-y-2">
                <label className="text-sm font-medium">Title (Optional)</label>
                <Input value={testForm.title || ""} onChange={e => setTestForm({...testForm, title: e.target.value})} placeholder="e.g. Subject Test" />
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Category</label>
              <select
                value={testForm.category || ""}
                onChange={e => setTestForm({...testForm, category: e.target.value as any})}
                className="flex h-9 w-full rounded-md border border-input bg-secondary/50 px-3 py-1 text-sm shadow-sm transition-colors mt-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="">None</option>
                <option value="general">General</option>
                <option value="language">Language</option>
                <option value="business_management">Business & Management</option>
                <option value="engineering_technical">Engineering & Technical</option>
                <option value="subject_specific">Subject Specific</option>
                <option value="entrance_test">Entrance Test</option>
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Status</label>
              <select
                value={testForm.status || "planned"}
                onChange={e => setTestForm({...testForm, status: e.target.value as any})}
                className="flex h-9 w-full rounded-md border border-input bg-secondary/50 px-3 py-1 text-sm shadow-sm transition-colors mt-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="planned">Planned</option>
                <option value="registered">Registered</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Target Date *</label>
              <Input type="date" required value={testForm.target_date || ""} onChange={e => setTestForm({...testForm, target_date: e.target.value})} />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Score Target *</label>
              <Input required value={testForm.score_target || ""} onChange={e => setTestForm({...testForm, score_target: e.target.value})} placeholder="e.g. 330+, 100+" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
             <div className="space-y-2">
                <label className="text-sm font-medium">Registration Date</label>
                <Input type="date" value={testForm.registration_date || ""} onChange={e => setTestForm({...testForm, registration_date: e.target.value})} />
             </div>
             <div className="space-y-2">
                <label className="text-sm font-medium">Registration Deadline</label>
                <Input type="date" value={testForm.registration_deadline || ""} onChange={e => setTestForm({...testForm, registration_deadline: e.target.value})} />
             </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
             <div className="space-y-2">
                <label className="text-sm font-medium">Registration Number</label>
                <Input value={testForm.registration_number || ""} onChange={e => setTestForm({...testForm, registration_number: e.target.value})} placeholder="e.g. REG-12345" />
             </div>
             <div className="space-y-2">
                <label className="text-sm font-medium">Portal URL</label>
                <Input type="url" value={testForm.portal_url || ""} onChange={e => setTestForm({...testForm, portal_url: e.target.value})} placeholder="https://..." />
             </div>
          </div>

          <div className="space-y-2">
             <label className="text-sm font-medium">Test Center / Details</label>
             <Input value={testForm.test_center || ""} onChange={e => setTestForm({...testForm, test_center: e.target.value})} placeholder="e.g. Prometric Center, New York (or 'Online At Home')" />
          </div>

          {testForm.status === 'completed' && (
            <div className="grid grid-cols-2 gap-4 p-4 border border-green-500/30 bg-green-500/5 rounded-lg">
              <div className="space-y-2">
                <label className="text-sm font-medium text-green-700 dark:text-green-400">Actual Score</label>
                <Input value={testForm.actual_score || ""} onChange={e => setTestForm({...testForm, actual_score: e.target.value})} placeholder="e.g. 332" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-green-700 dark:text-green-400">Score Valid Until</label>
                <Input type="date" value={testForm.score_valid_until || ""} onChange={e => setTestForm({...testForm, score_valid_until: e.target.value})} />
              </div>
              <div className="col-span-2 space-y-2">
                <label className="text-sm font-medium text-green-700 dark:text-green-400">Score Breakdown</label>
                <Input value={testForm.score_breakdown || ""} onChange={e => setTestForm({...testForm, score_breakdown: e.target.value})} placeholder="e.g. Quant: 170, Verbal: 162, AWA: 5.0" />
              </div>
            </div>
          )}

          <div className="space-y-2">
            <label className="text-sm font-medium">Notes</label>
            <Textarea 
              value={testForm.notes || ""} 
              onChange={e => setTestForm({...testForm, notes: e.target.value})} 
              placeholder="Preparation notes, materials, etc."
              className="resize-none h-20"
            />
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-border/50">
            <Button type="button" variant="outline" onClick={() => setIsTestDialogOpen(false)}>Cancel</Button>
            <Button type="submit" className="bg-academia hover:bg-academia/90 text-white">
              {editingTestId ? "Save Changes" : "Add Examination"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Practice Log Dialog */}
      {(() => {
        const activeTest = tests?.find(t => t._id === activeTestForPractice);
        const activeTestType = (activeTest?.test_type || "").trim().toUpperCase();
        const currentSources = MOCK_SOURCES[activeTestType] || [];

        return (
          <Dialog 
            open={isPracticeDialogOpen} 
            onClose={() => setIsPracticeDialogOpen(false)} 
            title={activeTest ? `Log Mock: ${activeTest.test_type}${activeTest.title ? ` (${activeTest.title})` : ''}` : "Add Practice Score"} 
            className="sm:max-w-[540px]"
          >
            <form onSubmit={handleSavePractice} className="space-y-4 mt-2">
              {activeTest && (
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-secondary/40 border border-border/50 text-xs">
                  <div className="flex items-center gap-2">
                    <Target className="w-3.5 h-3.5 text-academia" />
                    <span className="text-muted-foreground">Target Score:</span>
                    <span className="font-bold text-foreground">{activeTest.score_target}</span>
                  </div>
                  {activeTest.category && (
                    <span className="text-[11px] text-muted-foreground bg-secondary px-2 py-0.5 rounded capitalize">
                      {activeTest.category.replace('_', ' ')}
                    </span>
                  )}
                </div>
              )}

              {/* GRE Specific Sectional Form */}
              {activeTestType === "GRE" && (
                <div className="space-y-3 p-3.5 bg-secondary/30 rounded-lg border border-border/60">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-academia flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" /> GRE Sectional Scores
                    </span>
                    <span className="text-[10px] text-muted-foreground">Scale: 130–170 / AWA: 0–6.0</span>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-blue-500 flex items-center gap-1">
                        Verbal (V)
                      </label>
                      <Input 
                        type="number"
                        min={130}
                        max={170}
                        placeholder="130–170"
                        value={practiceForm.verbal || ""}
                        onChange={e => handleGreScoreChange('verbal', e.target.value)}
                        className="bg-card text-center font-semibold"
                      />
                      <span className="text-[10px] text-muted-foreground block text-center">130 to 170</span>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-purple-500 flex items-center gap-1">
                        Quantitative (Q)
                      </label>
                      <Input 
                        type="number"
                        min={130}
                        max={170}
                        placeholder="130–170"
                        value={practiceForm.quant || ""}
                        onChange={e => handleGreScoreChange('quant', e.target.value)}
                        className="bg-card text-center font-semibold"
                      />
                      <span className="text-[10px] text-muted-foreground block text-center">130 to 170</span>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-amber-500 flex items-center gap-1">
                        AWA (Writing)
                      </label>
                      <Input 
                        type="number"
                        step="0.5"
                        min={0}
                        max={6.0}
                        placeholder="0.0–6.0"
                        value={practiceForm.writing || ""}
                        onChange={e => handleGreScoreChange('writing', e.target.value)}
                        className="bg-card text-center font-semibold"
                      />
                      <span className="text-[10px] text-muted-foreground block text-center">0.0 to 6.0</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-2 rounded bg-card border border-border/70 text-xs">
                    <span className="text-muted-foreground">
                      Auto-sum (V + Q):{" "}
                      <strong className="text-foreground">
                        {practiceForm.verbal || "—"} + {practiceForm.quant || "—"}
                      </strong>
                    </span>
                    <span className="text-xs font-semibold text-academia">
                      {practiceForm.score ? `${practiceForm.score} / 340` : "—"}
                    </span>
                  </div>
                </div>
              )}

              {/* TOEFL Specific Sectional Form */}
              {activeTestType === "TOEFL" && (
                <div className="space-y-3 p-3.5 bg-secondary/30 rounded-lg border border-border/60">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-academia flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" /> TOEFL Sections (0–30 each)
                    </span>
                    <span className="text-[10px] text-muted-foreground">Total scale: 0–120</span>
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-muted-foreground block text-center">Reading</label>
                      <Input 
                        type="number"
                        min={0}
                        max={30}
                        placeholder="0–30"
                        value={sectionalHelper.s1 || ""}
                        onChange={e => handleToeflSectionChange('s1', e.target.value)}
                        className="bg-card text-center text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-muted-foreground block text-center">Listening</label>
                      <Input 
                        type="number"
                        min={0}
                        max={30}
                        placeholder="0–30"
                        value={sectionalHelper.s2 || ""}
                        onChange={e => handleToeflSectionChange('s2', e.target.value)}
                        className="bg-card text-center text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-muted-foreground block text-center">Speaking</label>
                      <Input 
                        type="number"
                        min={0}
                        max={30}
                        placeholder="0–30"
                        value={sectionalHelper.s3 || ""}
                        onChange={e => handleToeflSectionChange('s3', e.target.value)}
                        className="bg-card text-center text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-muted-foreground block text-center">Writing</label>
                      <Input 
                        type="number"
                        min={0}
                        max={30}
                        placeholder="0–30"
                        value={sectionalHelper.s4 || ""}
                        onChange={e => handleToeflSectionChange('s4', e.target.value)}
                        className="bg-card text-center text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* IELTS Specific Sectional Form */}
              {activeTestType === "IELTS" && (
                <div className="space-y-3 p-3.5 bg-secondary/30 rounded-lg border border-border/60">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-academia flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" /> IELTS Bands (0.0–9.0)
                    </span>
                    <span className="text-[10px] text-muted-foreground">Overall Band Score</span>
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-muted-foreground block text-center">Listening</label>
                      <Input 
                        type="number"
                        step="0.5"
                        min={0}
                        max={9.0}
                        placeholder="0–9"
                        value={sectionalHelper.s1 || ""}
                        onChange={e => handleIeltsSectionChange('s1', e.target.value)}
                        className="bg-card text-center text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-muted-foreground block text-center">Reading</label>
                      <Input 
                        type="number"
                        step="0.5"
                        min={0}
                        max={9.0}
                        placeholder="0–9"
                        value={sectionalHelper.s2 || ""}
                        onChange={e => handleIeltsSectionChange('s2', e.target.value)}
                        className="bg-card text-center text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-muted-foreground block text-center">Writing</label>
                      <Input 
                        type="number"
                        step="0.5"
                        min={0}
                        max={9.0}
                        placeholder="0–9"
                        value={sectionalHelper.s3 || ""}
                        onChange={e => handleIeltsSectionChange('s3', e.target.value)}
                        className="bg-card text-center text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-muted-foreground block text-center">Speaking</label>
                      <Input 
                        type="number"
                        step="0.5"
                        min={0}
                        max={9.0}
                        placeholder="0–9"
                        value={sectionalHelper.s4 || ""}
                        onChange={e => handleIeltsSectionChange('s4', e.target.value)}
                        className="bg-card text-center text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* GMAT Specific Sectional Form */}
              {activeTestType === "GMAT" && (
                <div className="space-y-3 p-3.5 bg-secondary/30 rounded-lg border border-border/60">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-academia flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" /> GMAT Sectional Breakdown
                    </span>
                    <span className="text-[10px] text-muted-foreground">Focus Edition (205–805)</span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-purple-500 block text-center">Quantitative</label>
                      <Input 
                        placeholder="e.g. 84"
                        value={sectionalHelper.s1 || ""}
                        onChange={e => handleGmatSectionChange('s1', e.target.value)}
                        className="bg-card text-center text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-blue-500 block text-center">Verbal</label>
                      <Input 
                        placeholder="e.g. 82"
                        value={sectionalHelper.s2 || ""}
                        onChange={e => handleGmatSectionChange('s2', e.target.value)}
                        className="bg-card text-center text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-amber-500 block text-center">Data Insights</label>
                      <Input 
                        placeholder="e.g. 80"
                        value={sectionalHelper.s3 || ""}
                        onChange={e => handleGmatSectionChange('s3', e.target.value)}
                        className="bg-card text-center text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* GATE Specific Sectional Form */}
              {activeTestType === "GATE" && (
                <div className="space-y-3 p-3.5 bg-secondary/30 rounded-lg border border-border/60">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-academia flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" /> GATE Details
                    </span>
                    <span className="text-[10px] text-muted-foreground">Marks / Score / Rank</span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-muted-foreground block text-center">Marks (out of 100)</label>
                      <Input 
                        placeholder="e.g. 74.5"
                        value={sectionalHelper.s1 || ""}
                        onChange={e => handleGateSectionChange('s1', e.target.value)}
                        className="bg-card text-center text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-muted-foreground block text-center">GATE Score (/1000)</label>
                      <Input 
                        placeholder="e.g. 820"
                        value={sectionalHelper.s2 || ""}
                        onChange={e => handleGateSectionChange('s2', e.target.value)}
                        className="bg-card text-center text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-muted-foreground block text-center">AIR / Rank</label>
                      <Input 
                        placeholder="e.g. 142"
                        value={sectionalHelper.s3 || ""}
                        onChange={e => handleGateSectionChange('s3', e.target.value)}
                        className="bg-card text-center text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Score & Date row */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium flex items-center gap-1">
                    Total Mock Score *
                  </label>
                  <Input 
                    required 
                    value={practiceForm.score || ""} 
                    onChange={e => setPracticeForm({...practiceForm, score: e.target.value})} 
                    placeholder={
                      activeTestType === 'GRE' ? "e.g. 328" :
                      activeTestType === 'TOEFL' ? "e.g. 108" :
                      activeTestType === 'IELTS' ? "e.g. 7.5" :
                      activeTestType === 'GMAT' ? "e.g. 685" : "e.g. 320"
                    }
                    className="font-semibold text-foreground"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Date Taken *</label>
                  <Input 
                    type="date" 
                    required 
                    value={practiceForm.date || ""} 
                    onChange={e => setPracticeForm({...practiceForm, date: e.target.value})} 
                  />
                </div>
              </div>

              {/* Mock Test Source / Provider */}
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Mock Test Source / Provider</label>
                {currentSources.length > 0 ? (
                  <div className="space-y-1.5">
                    <select
                      className="flex h-9 w-full rounded-md border border-input bg-secondary/50 px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      value={currentSources.includes(practiceForm.source) ? practiceForm.source : (practiceForm.source ? "custom" : "")}
                      onChange={e => {
                        if (e.target.value === "custom") {
                          setPracticeForm(prev => ({ ...prev, source: "" }));
                        } else {
                          setPracticeForm(prev => ({ ...prev, source: e.target.value }));
                        }
                      }}
                    >
                      <option value="">-- Select Mock Test Provider or Preset --</option>
                      {currentSources.map(src => (
                        <option key={src} value={src}>{src}</option>
                      ))}
                      <option value="custom">Custom Provider / Other...</option>
                    </select>

                    {(!currentSources.includes(practiceForm.source) || practiceForm.source === "") && (
                      <Input 
                        placeholder="Enter mock exam provider or test name..."
                        value={practiceForm.source || ""}
                        onChange={e => setPracticeForm({...practiceForm, source: e.target.value})}
                        className="text-xs"
                      />
                    )}
                  </div>
                ) : (
                  <Input 
                    placeholder="e.g. Official Practice Test 1, Diagnostic Mock..."
                    value={practiceForm.source || ""}
                    onChange={e => setPracticeForm({...practiceForm, source: e.target.value})}
                  />
                )}
              </div>

              {/* Diagnostic Notes */}
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Diagnostic Notes & Areas to Improve</label>
                <Textarea
                  value={practiceForm.notes || ""} 
                  onChange={e => setPracticeForm({...practiceForm, notes: e.target.value})} 
                  placeholder="e.g. Good pacing on Verbal; need to review Probability and Coordinate Geometry."
                  className="resize-none h-20 text-xs"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-border/50">
                <Button type="button" variant="outline" onClick={() => setIsPracticeDialogOpen(false)}>Cancel</Button>
                <Button type="submit" className="bg-academia hover:bg-academia/90 text-white font-medium">
                  Save Practice Score
                </Button>
              </div>
            </form>
          </Dialog>
        );
      })()}

      {/* Complete Exam Modal */}
      {completingTest && (
        <CompleteTestDialog
          test={completingTest}
          open={!!completingTest}
          onClose={() => setCompletingTest(null)}
          onComplete={async (data) => {
            await updateTestPrep({
              id: completingTest._id,
              status: "completed",
              actual_score: data.actual_score,
              score_breakdown: data.score_breakdown,
              score_valid_until: data.score_valid_until,
              notes: data.notes,
            });
          }}
        />
      )}

    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Complete Test Dialog Component
// ─────────────────────────────────────────────────────────────────────────────
function CompleteTestDialog({
  test,
  open,
  onClose,
  onComplete,
}: {
  test: any;
  open: boolean;
  onClose: () => void;
  onComplete: (data: {
    actual_score: string;
    score_breakdown?: string;
    score_valid_until?: number;
    notes?: string;
  }) => Promise<void>;
}) {
  if (!open || !test) return null;

  return (
    <CompleteTestDialogBody
      key={test._id}
      test={test}
      open={open}
      onClose={onClose}
      onComplete={onComplete}
    />
  );
}

function getParsedSectionScores(test: any, norm: string) {
  const text = `${test?.actual_score || ""} ${test?.score_breakdown || ""}`;
  let greV = "", greQ = "", greAwa = "";
  let toeflR = "", toeflL = "", toeflS = "", toeflW = "";
  let ieltsL = "", ieltsR = "", ieltsW = "", ieltsS = "";
  if (norm === "GRE") {
    greV = text.match(/(?:v|verbal)[\s:]*([0-9]{2,3})/i)?.[1] || "";
    greQ = text.match(/(?:q|quant|quantitative)[\s:]*([0-9]{2,3})/i)?.[1] || "";
    greAwa = text.match(/(?:awa|writing|w)[\s:]*([0-9]+(?:\.[0-9]+)?)/i)?.[1] || "";
  } else if (norm === "TOEFL") {
    toeflR = text.match(/(?:r|reading)[\s:]*([0-9]{1,2})/i)?.[1] || "";
    toeflL = text.match(/(?:l|listening)[\s:]*([0-9]{1,2})/i)?.[1] || "";
    toeflS = text.match(/(?:s|speaking)[\s:]*([0-9]{1,2})/i)?.[1] || "";
    toeflW = text.match(/(?:w|writing)[\s:]*([0-9]{1,2})/i)?.[1] || "";
  } else if (norm === "IELTS") {
    ieltsL = text.match(/L[:\s]*([0-9.]+)/i)?.[1] || "";
    ieltsR = text.match(/R[:\s]*([0-9.]+)/i)?.[1] || "";
    ieltsW = text.match(/W[:\s]*([0-9.]+)/i)?.[1] || "";
    ieltsS = text.match(/S[:\s]*([0-9.]+)/i)?.[1] || "";
  }
  return { greV, greQ, greAwa, toeflR, toeflL, toeflS, toeflW, ieltsL, ieltsR, ieltsW, ieltsS };
}

function getDefaultValidUntil(test: any, norm: string): string {
  if (test?.score_valid_until) {
    return toDateInputValue(test.score_valid_until);
  }
  const base = test?.target_date ? new Date(test.target_date) : new Date();
  const validityYears = norm === "GMAT" ? 5 : norm === "GATE" ? 3 : 2;
  const validDate = new Date(base);
  validDate.setFullYear(validDate.getFullYear() + validityYears);
  return toDateInputValue(validDate);
}

function CompleteTestDialogBody({
  test,
  open,
  onClose,
  onComplete,
}: {
  test: any;
  open: boolean;
  onClose: () => void;
  onComplete: (data: {
    actual_score: string;
    score_breakdown?: string;
    score_valid_until?: number;
    notes?: string;
  }) => Promise<void>;
}) {
  const { toast } = useFeedback();
  const norm = (test?.test_type || "").trim().toUpperCase();
  const initialScores = getParsedSectionScores(test, norm);

  // GRE fields
  const [greV, setGreV] = useState(initialScores.greV);
  const [greQ, setGreQ] = useState(initialScores.greQ);
  const [greAwa, setGreAwa] = useState(initialScores.greAwa);

  // TOEFL fields
  const [toeflR, setToeflR] = useState(initialScores.toeflR);
  const [toeflL, setToeflL] = useState(initialScores.toeflL);
  const [toeflS, setToeflS] = useState(initialScores.toeflS);
  const [toeflW, setToeflW] = useState(initialScores.toeflW);

  // IELTS fields
  const [ieltsL, setIeltsL] = useState(initialScores.ieltsL);
  const [ieltsR, setIeltsR] = useState(initialScores.ieltsR);
  const [ieltsW, setIeltsW] = useState(initialScores.ieltsW);
  const [ieltsS, setIeltsS] = useState(initialScores.ieltsS);

  // General fields
  const [finalScore, setFinalScore] = useState(test?.actual_score || "");
  const [breakdown, setBreakdown] = useState(test?.score_breakdown || "");
  const [validUntil, setValidUntil] = useState(() => getDefaultValidUntil(test, norm));
  const [notes, setNotes] = useState(test?.notes || "");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleGreChange = (v: string, q: string, awa: string) => {
    setGreV(v);
    setGreQ(q);
    setGreAwa(awa);
    const vn = parseInt(v, 10);
    const qn = parseInt(q, 10);
    if (!isNaN(vn) && !isNaN(qn)) {
      setFinalScore(String(vn + qn));
    } else if (!isNaN(vn)) {
      setFinalScore(String(vn));
    } else if (!isNaN(qn)) {
      setFinalScore(String(qn));
    }
    const parts = [];
    if (v) parts.push(`Verbal: ${v}`);
    if (q) parts.push(`Quant: ${q}`);
    if (awa) parts.push(`AWA: ${awa}`);
    setBreakdown(parts.join(" | "));
  };

  const handleToeflChange = (r: string, l: string, s: string, w: string) => {
    setToeflR(r);
    setToeflL(l);
    setToeflS(s);
    setToeflW(w);
    const rn = parseInt(r, 10) || 0;
    const ln = parseInt(l, 10) || 0;
    const sn = parseInt(s, 10) || 0;
    const wn = parseInt(w, 10) || 0;
    if (r || l || s || w) {
      setFinalScore(String(rn + ln + sn + wn));
      setBreakdown(`R: ${r || "-"} | L: ${l || "-"} | S: ${s || "-"} | W: ${w || "-"}`);
    }
  };

  const handleIeltsChange = (l: string, r: string, w: string, s: string) => {
    setIeltsL(l);
    setIeltsR(r);
    setIeltsW(w);
    setIeltsS(s);
    const nums = [l, r, w, s].map((x) => parseFloat(x)).filter((n) => !isNaN(n));
    if (nums.length > 0) {
      const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
      const band = (Math.round(avg * 2) / 2).toFixed(1);
      setFinalScore(band);
      setBreakdown(`L: ${l || "-"} | R: ${r || "-"} | W: ${w || "-"} | S: ${s || "-"}`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!finalScore.trim()) {
      toast.error("Please enter the official total score.");
      return;
    }
    setIsSubmitting(true);
    try {
      await onComplete({
        actual_score: finalScore.trim(),
        score_breakdown: breakdown.trim() || undefined,
        score_valid_until: fromDateInputValue(validUntil) ?? undefined,
        notes: notes.trim() || undefined,
      });
      onClose();
    } catch (err: any) {
      toast.error("Failed to complete test: " + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Mark Completed: ${test?.test_type || "Examination"}`}
      description="Record your official test score, sectional breakdown, and validity date. This will evaluate all program cutoffs and allow setting off requirements."
      className="sm:max-w-[540px]"
    >
      <form onSubmit={handleSubmit} className="space-y-4 pt-2">
        {/* GRE Specialized Sectional Form */}
        {norm === "GRE" && (
          <div className="p-3.5 bg-secondary/30 rounded-xl border border-border/60 space-y-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-academia flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> GRE Official Section Scores
            </span>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="text-xs font-medium text-muted-foreground block text-center mb-1">
                  Verbal (130–170)
                </label>
                <Input
                  type="number"
                  min={130}
                  max={170}
                  placeholder="160"
                  value={greV}
                  onChange={(e) => handleGreChange(e.target.value, greQ, greAwa)}
                  className="text-center font-bold text-sm bg-card"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground block text-center mb-1">
                  Quant (130–170)
                </label>
                <Input
                  type="number"
                  min={130}
                  max={170}
                  placeholder="167"
                  value={greQ}
                  onChange={(e) => handleGreChange(greV, e.target.value, greAwa)}
                  className="text-center font-bold text-sm bg-card"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground block text-center mb-1">
                  AWA (0.0–6.0)
                </label>
                <Input
                  type="number"
                  step="0.5"
                  min={0}
                  max={6.0}
                  placeholder="4.5"
                  value={greAwa}
                  onChange={(e) => handleGreChange(greV, greQ, e.target.value)}
                  className="text-center font-bold text-sm bg-card"
                />
              </div>
            </div>
          </div>
        )}

        {/* TOEFL Specialized Sectional Form */}
        {norm === "TOEFL" && (
          <div className="p-3.5 bg-secondary/30 rounded-xl border border-border/60 space-y-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-academia flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> TOEFL iBT Section Scores (0–30)
            </span>
            <div className="grid grid-cols-4 gap-2">
              <div>
                <label className="text-[11px] font-medium text-muted-foreground block text-center mb-1">Reading</label>
                <Input
                  type="number"
                  min={0}
                  max={30}
                  placeholder="28"
                  value={toeflR}
                  onChange={(e) => handleToeflChange(e.target.value, toeflL, toeflS, toeflW)}
                  className="text-center text-xs bg-card"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-muted-foreground block text-center mb-1">Listening</label>
                <Input
                  type="number"
                  min={0}
                  max={30}
                  placeholder="28"
                  value={toeflL}
                  onChange={(e) => handleToeflChange(toeflR, e.target.value, toeflS, toeflW)}
                  className="text-center text-xs bg-card"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-muted-foreground block text-center mb-1">Speaking</label>
                <Input
                  type="number"
                  min={0}
                  max={30}
                  placeholder="26"
                  value={toeflS}
                  onChange={(e) => handleToeflChange(toeflR, toeflL, e.target.value, toeflW)}
                  className="text-center text-xs bg-card"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-muted-foreground block text-center mb-1">Writing</label>
                <Input
                  type="number"
                  min={0}
                  max={30}
                  placeholder="27"
                  value={toeflW}
                  onChange={(e) => handleToeflChange(toeflR, toeflL, toeflS, e.target.value)}
                  className="text-center text-xs bg-card"
                />
              </div>
            </div>
          </div>
        )}

        {/* IELTS Specialized Sectional Form */}
        {norm === "IELTS" && (
          <div className="p-3.5 bg-secondary/30 rounded-xl border border-border/60 space-y-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-academia flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> IELTS Band Scores (0.0–9.0)
            </span>
            <div className="grid grid-cols-4 gap-2">
              <div>
                <label className="text-[11px] font-medium text-muted-foreground block text-center mb-1">Listening</label>
                <Input
                  type="number"
                  step="0.5"
                  min={0}
                  max={9}
                  placeholder="8.5"
                  value={ieltsL}
                  onChange={(e) => handleIeltsChange(e.target.value, ieltsR, ieltsW, ieltsS)}
                  className="text-center text-xs bg-card"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-muted-foreground block text-center mb-1">Reading</label>
                <Input
                  type="number"
                  step="0.5"
                  min={0}
                  max={9}
                  placeholder="8.5"
                  value={ieltsR}
                  onChange={(e) => handleIeltsChange(ieltsL, e.target.value, ieltsW, ieltsS)}
                  className="text-center text-xs bg-card"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-muted-foreground block text-center mb-1">Writing</label>
                <Input
                  type="number"
                  step="0.5"
                  min={0}
                  max={9}
                  placeholder="7.5"
                  value={ieltsW}
                  onChange={(e) => handleIeltsChange(ieltsL, ieltsR, e.target.value, ieltsS)}
                  className="text-center text-xs bg-card"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-muted-foreground block text-center mb-1">Speaking</label>
                <Input
                  type="number"
                  step="0.5"
                  min={0}
                  max={9}
                  placeholder="8.0"
                  value={ieltsS}
                  onChange={(e) => handleIeltsChange(ieltsL, ieltsR, ieltsW, e.target.value)}
                  className="text-center text-xs bg-card"
                />
              </div>
            </div>
          </div>
        )}

        {/* Total Score & Breakdown */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block mb-1">
              Final Official Score *
            </label>
            <Input
              required
              placeholder="e.g. 327 or 110 or 8.0"
              value={finalScore}
              onChange={(e) => setFinalScore(e.target.value)}
              className="text-sm font-bold bg-background"
            />
          </div>
          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block mb-1">
              Score Valid Until
            </label>
            <Input
              type="date"
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
              className="text-xs bg-background"
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block mb-1">
            Sectional Breakdown
          </label>
          <Input
            placeholder="e.g. Verbal: 161 | Quant: 166 | AWA: 4.5"
            value={breakdown}
            onChange={(e) => setBreakdown(e.target.value)}
            className="text-xs bg-background font-mono"
          />
        </div>

        <div>
          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block mb-1">
            Notes / Official Score Report Info
          </label>
          <Textarea
            rows={2}
            placeholder="e.g. ETS Registration Number 1234567; sent free score reports to Stanford & CMU."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="text-xs bg-background"
          />
        </div>

        <div className="pt-3 border-t border-border/50 flex justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={isSubmitting || !finalScore.trim()}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium flex items-center gap-1.5"
          >
            {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
            <span>Save & Set As Completed</span>
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
