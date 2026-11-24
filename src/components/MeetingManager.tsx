import React, { useState, useEffect, useRef } from 'react';
import { Meeting, DailyReport, User, MeetingAttachment, MeetingImportantItem } from '../types';
import { USERS } from '../data';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import { 
  Calendar, 
  MapPin, 
  User as UserIcon, 
  Sparkles, 
  Cpu, 
  ClipboardCopy, 
  Check, 
  PenTool, 
  PlusCircle,
  FileText,
  Clock,
  Trash2,
  Edit,
  ShieldAlert,
  Bold,
  Italic,
  Underline,
  List,
  CheckSquare,
  Image as ImageIcon,
  ChevronDown,
  CheckCircle,
  X,
  Paperclip,
  Tag,
  Upload,
  Eye,
  Printer,
  FileDown,
  BarChart3,
  Activity,
  AlertTriangle,
  FileSpreadsheet,
  Layers,
  Save,
  RefreshCw,
  Plus,
  Search,
  SlidersHorizontal,
  Bookmark,
  Share2,
  ArrowLeft
} from 'lucide-react';

const MarkdownRenderer = ({ content }: { content: string }) => {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[rehypeRaw]}
      components={{
        h1: ({ children }) => <h1 className="text-xs font-black text-slate-900 border-b border-indigo-100 pb-1 mt-4 mb-2 first:mt-0 uppercase tracking-wide flex items-center gap-1.5">{children}</h1>,
        h2: ({ children }) => <h2 className="text-[11px] font-bold text-slate-800 mt-3 mb-1.5 first:mt-0 flex items-center gap-1">{children}</h2>,
        h3: ({ children }) => <h3 className="text-[10px] font-bold text-slate-700 mt-2.5 mb-1">{children}</h3>,
        p: ({ children }) => <p className="mb-2 last:mb-0 leading-relaxed text-slate-700 text-xs">{children}</p>,
        ul: ({ children }) => <ul className="list-disc pl-4 mb-2.5 space-y-1 text-xs text-slate-700">{children}</ul>,
        ol: ({ children }) => <ol className="list-decimal pl-4 mb-2.5 space-y-1 text-xs text-slate-700">{children}</ol>,
        li: ({ children }) => <li className="leading-relaxed">{children}</li>,
        blockquote: ({ children }) => <blockquote className="border-l-3 border-indigo-400 bg-slate-50/70 pl-3 py-1.5 my-2.5 text-slate-600 italic rounded-r text-xs">{children}</blockquote>,
        a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer" className="text-indigo-600 hover:text-indigo-800 underline font-bold">{children}</a>,
        img: ({ src, alt }) => (
          <div className="my-3 space-y-1 bg-slate-50 border border-slate-200 p-1.5 rounded-lg max-w-sm mx-auto shadow-xs">
            <img referrerPolicy="no-referrer" src={src} alt={alt} className="w-full h-auto rounded max-h-56 object-cover" />
            {alt && <div className="text-[9px] text-slate-500 text-center font-bold italic">{alt}</div>}
          </div>
        ),
        input: ({ type, checked }) => {
          if (type === 'checkbox') {
            return (
              <input
                type="checkbox"
                checked={!!checked}
                readOnly
                className="w-3.5 h-3.5 mr-1 rounded border-slate-300 text-indigo-600 focus:ring-0 inline-block align-middle cursor-default"
              />
            );
          }
          return <input type={type} />;
        },
        u: ({ children }) => <span className="underline decoration-indigo-400/50 decoration-1 underline-offset-2">{children}</span>,
        mark: ({ children }) => <mark className="bg-yellow-100 text-slate-900 px-0.5 rounded-sm">{children}</mark>
      }}
    >
      {content}
    </ReactMarkdown>
  );
};

const getCurrentLocalDateTimeString = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
};

const PRESET_TAGS = [
  { label: '⚡ Quan trọng', color: 'bg-amber-100 text-amber-800 border-amber-300' },
  { label: '🚨 Khẩn cấp', color: 'bg-rose-100 text-rose-800 border-rose-300' },
  { label: '📋 Chỉ đạo Trưởng khoa', color: 'bg-indigo-100 text-indigo-800 border-indigo-300' },
  { label: '⚠️ Sự cố máy móc', color: 'bg-orange-100 text-orange-800 border-orange-300' },
  { label: '💡 Đề xuất cải tiến', color: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  { label: '💊 Vật tư y tế', color: 'bg-purple-100 text-purple-800 border-purple-300' },
  { label: '👥 Phân công nhiệm vụ', color: 'bg-blue-100 text-blue-800 border-blue-300' },
  { label: '🔬 Kiểm chuẩn IQC', color: 'bg-teal-100 text-teal-800 border-teal-300' },
];

const MEDICAL_IMAGE_PRESETS = [
  {
    name: '🖼️ Siêu âm bụng tổng quát',
    desc: 'Hình ảnh siêu âm gan, lách, thận mặt cắt chuẩn Doppler màu',
    url: 'https://images.unsplash.com/photo-1579684389782-64d84b5e901d?w=600&auto=format&fit=crop'
  },
  {
    name: '🖼️ Nội soi dạ dày tá tràng',
    desc: 'Hình ảnh nội soi niêm mạc dạ dày vùng hang vị (CLO Test HP+)',
    url: 'https://images.unsplash.com/photo-1559757175-5700dde675bc?w=600&auto=format&fit=crop'
  },
  {
    name: '🖼️ Phim X-quang kỹ thuật số',
    desc: 'Phim X-quang ngực thẳng tiêu chuẩn kỹ thuật số DR',
    url: 'https://images.unsplash.com/photo-1516549655169-df83a0774514?w=600&auto=format&fit=crop'
  },
  {
    name: '🖼️ Biểu đồ kiểm chuẩn IQC',
    desc: 'Biểu đồ Levey-Jennings kiểm chuẩn hóa sinh xét nghiệm',
    url: 'https://images.unsplash.com/photo-1532187863486-abf9dbad1b69?w=600&auto=format&fit=crop'
  }
];

const MEDICAL_CHECKLIST_TEMPLATES = [
  {
    title: '📋 Kiểm tra máy móc & thiết bị đầu ca',
    text: `\n### KIỂM TRA ĐẦU CA:\n- [ ] Kiểm tra nguồn điện và hệ thống UPS máy siêu âm\n- [ ] Kiểm tra áp lực hút và bộ dây soi mềm phòng nội soi\n- [ ] Chạy mẫu chứng nội kiểm (IQC) máy sinh hóa\n- [ ] Kiểm tra bóng phát tia và tấm nhận ảnh X-quang DR\n`
  },
  {
    title: '🏥 Quy trình an toàn người bệnh & nhiễm khuẩn',
    text: `\n### AN TOÀN & CHỐNG NHIỄM KHUẨN:\n- [ ] Khử khuẩn mức độ cao dây soi mềm đúng thời gian ngâm quy định\n- [ ] Khảo sát tiền mê & dị ứng thuốc cản quang/gây mê\n- [ ] Đối chiếu thông tin 3 đúng (Đúng người - Đúng chỉ định - Đúng vị trí)\n`
  },
  {
    title: '📦 Dự trù vật tư tiêu hao & thuốc thử',
    text: `\n### DỰ TRÙ VẬT TƯ TIÊU HAO:\n- [ ] Bổ sung gel siêu âm & giấy in nhiệt kết quả\n- [ ] Dự trù kit thử Clotest và kìm sinh thiết nội soi\n- [ ] Kiểm tra hạn dùng hóa chất xét nghiệm huyết học và sinh hóa\n`
  }
];

interface MeetingManagerProps {
  meetings: Meeting[];
  reports: DailyReport[];
  currentUser: User;
  onSaveMeeting: (meeting: Meeting) => Promise<void>;
  onGenerateAIExtract: (meetingId: string, notes: string, dateMetrics?: any) => Promise<string>;
  onDeleteMeeting: (meetingId: string) => Promise<void>;
  selectedMeetingIdProp?: string;
}

export default function MeetingManager({
  meetings,
  reports,
  currentUser,
  onSaveMeeting,
  onDeleteMeeting,
  selectedMeetingIdProp
}: MeetingManagerProps) {
  const [selectedMeetingId, setSelectedMeetingId] = useState<string>(selectedMeetingIdProp || meetings[0]?.id || '');
  const [mobileView, setMobileView] = useState<'list' | 'detail'>(selectedMeetingIdProp ? 'detail' : 'list');
  const [isCreating, setIsCreating] = useState(false);
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const [isSummarizingReports, setIsSummarizingReports] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Active sub-navigation tab inside Meeting Details
  const [mainTab, setMainTab] = useState<'notes' | 'reports_summary' | 'minutes'>('notes');

  // RBAC permissions variables
  const [isEditingDetails, setIsEditingDetails] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Digital Notes state
  const [notesText, setNotesText] = useState('');
  const [notesSavedSuccess, setNotesSavedSuccess] = useState(false);
  const [editorTab, setEditorTab] = useState<'soanthao' | 'xemtruoc'>('soanthao');
  const [showTemplateMenu, setShowTemplateMenu] = useState(false);
  const [showImagePresets, setShowImagePresets] = useState(false);

  // Tags & Important points state
  const [meetingTags, setMeetingTags] = useState<string[]>([]);
  const [importantItems, setImportantItems] = useState<MeetingImportantItem[]>([]);
  const [isAddingItem, setIsAddingItem] = useState(false);
  const [newItemTag, setNewItemTag] = useState(PRESET_TAGS[0].label);
  const [newItemTitle, setNewItemTitle] = useState('');
  const [newItemDetails, setNewItemDetails] = useState('');
  const [newItemPriority, setNewItemPriority] = useState<'high' | 'medium' | 'normal'>('high');
  const [newItemAssignee, setNewItemAssignee] = useState('');
  const [newItemDeadline, setNewItemDeadline] = useState('');
  const [tagFilter, setTagFilter] = useState<string>('all');

  // Attachments state
  const [attachments, setAttachments] = useState<MeetingAttachment[]>([]);
  const [previewAttachment, setPreviewAttachment] = useState<MeetingAttachment | null>(null);
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Clinical Report Summarizer state
  const [selectedReportDates, setSelectedReportDates] = useState<string[]>([]);
  const [clinicalSummaryText, setClinicalSummaryText] = useState<string>('');
  const [summaryStats, setSummaryStats] = useState<any>(null);
  const [customSummaryPrompt, setCustomSummaryPrompt] = useState<string>('');

  // AI Meeting Minutes state
  const [minutesDraftText, setMinutesDraftText] = useState<string>('');
  const [minutesViewMode, setMinutesViewMode] = useState<'preview' | 'edit'>('preview');

  // Search & Filter meetings
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'scheduled' | 'completed'>('all');

  // Form states for creating / editing meeting metadata
  const [formTitle, setFormTitle] = useState('');
  const [formDateTime, setFormDateTime] = useState('');
  const [formVenue, setFormVenue] = useState('Phòng hội chẩn khoa Cận lâm sàng');
  const [formChairperson, setFormChairperson] = useState('BS. Lê Minh Tâm');
  const [formSecretary, setFormSecretary] = useState('BS. Trần Thị Mai');
  const [formAttendees, setFormAttendees] = useState<string[]>(['BS. Lê Minh Tâm', 'BS. Trần Thị Mai']);
  const [formAgenda, setFormAgenda] = useState('');

  const activeMeeting = meetings.find(m => m.id === selectedMeetingId) || meetings[0];

  // RBAC Permission calculation
  const getPermissions = () => {
    const isAdmin = currentUser.role === 'admin';
    const isDoctor = currentUser.role === 'truongKhoa' || currentUser.role === 'phoKhoa' || currentUser.role === 'general';
    const isMeetingCreator = activeMeeting?.createdBy === currentUser.id;
    const isChairperson = activeMeeting?.chairperson === currentUser.name;
    const isSecretary = activeMeeting?.secretary === currentUser.name;

    const canEditDetails = isAdmin || isMeetingCreator || isChairperson;
    const canDeleteMeeting = isAdmin || isMeetingCreator;
    const canSaveNotes = true; // All authenticated medical staff can take notes
    const canApproveMinutes = isAdmin || isChairperson || currentUser.role === 'truongKhoa';

    return {
      canEditDetails,
      canDeleteMeeting,
      canSaveNotes,
      canApproveMinutes,
      isCreator: isMeetingCreator,
      isChairperson,
      isSecretary
    };
  };

  const perms = getPermissions();

  // Synchronize selectedMeetingIdProp on navigation from Search
  useEffect(() => {
    if (selectedMeetingIdProp) {
      setSelectedMeetingId(selectedMeetingIdProp);
      setMobileView('detail');
    }
  }, [selectedMeetingIdProp]);

  // Synchronize state when activeMeeting changes
  useEffect(() => {
    if (activeMeeting) {
      setNotesText(activeMeeting.notes || '');
      setMeetingTags(activeMeeting.tags || []);
      setImportantItems(activeMeeting.importantPoints || []);
      setAttachments(activeMeeting.attachments || []);
      setSelectedReportDates(
        activeMeeting.selectedReportDates && activeMeeting.selectedReportDates.length > 0
          ? activeMeeting.selectedReportDates
          : reports[0] ? [reports[0].date] : []
      );
      setClinicalSummaryText(activeMeeting.clinicalSummary || '');
      setMinutesDraftText(activeMeeting.minutesDraft || activeMeeting.minutes || '');

      setFormTitle(activeMeeting.title);
      setFormDateTime(activeMeeting.dateTime);
      setFormVenue(activeMeeting.venue);
      setFormChairperson(activeMeeting.chairperson);
      setFormSecretary(activeMeeting.secretary);
      setFormAttendees(activeMeeting.attendees || []);
      setFormAgenda(activeMeeting.agenda);
    }
  }, [activeMeeting?.id]);

  // Insert markdown format into notes
  const insertFormat = (before: string, after: string = '') => {
    const textarea = document.getElementById('digital-notes-textarea') as HTMLTextAreaElement;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const previousText = textarea.value;
    const selected = previousText.substring(start, end);
    const newText = previousText.substring(0, start) + before + selected + after + previousText.substring(end);

    setNotesText(newText);
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + before.length, end + before.length);
    }, 50);
  };

  // Keyboard shortcut helper
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'b') {
      e.preventDefault();
      insertFormat('**', '**');
    } else if ((e.ctrlKey || e.metaKey) && e.key === 'i') {
      e.preventDefault();
      insertFormat('*', '*');
    } else if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      handleSaveAllNotes();
    }
  };

  // Save notes, tags, important points, attachments
  const handleSaveAllNotes = async () => {
    if (!activeMeeting || !perms.canSaveNotes) return;
    try {
      const updated: Meeting = {
        ...activeMeeting,
        notes: notesText,
        tags: meetingTags,
        importantPoints: importantItems,
        attachments: attachments,
        selectedReportDates: selectedReportDates,
        clinicalSummary: clinicalSummaryText,
        minutesDraft: minutesDraftText,
        minutes: minutesDraftText || activeMeeting.minutes
      };
      await onSaveMeeting(updated);
      setNotesSavedSuccess(true);
      setTimeout(() => setNotesSavedSuccess(false), 2500);
    } catch (e) {
      console.error('Error saving notes:', e);
    }
  };

  // Tag Management
  const handleToggleTag = (tagLabel: string) => {
    if (meetingTags.includes(tagLabel)) {
      setMeetingTags(meetingTags.filter(t => t !== tagLabel));
    } else {
      setMeetingTags([...meetingTags, tagLabel]);
    }
  };

  // Add Important Point
  const handleAddImportantItem = () => {
    if (!newItemTitle.trim()) return;
    const newItem: MeetingImportantItem = {
      id: 'ip_' + Date.now(),
      tag: newItemTag,
      title: newItemTitle.trim(),
      details: newItemDetails.trim() || undefined,
      priority: newItemPriority,
      status: 'pending',
      assignee: newItemAssignee.trim() || undefined,
      deadline: newItemDeadline || undefined,
      createdAt: new Date().toISOString()
    };

    const updatedItems = [newItem, ...importantItems];
    setImportantItems(updatedItems);
    if (!meetingTags.includes(newItemTag)) {
      setMeetingTags([...meetingTags, newItemTag]);
    }

    // Reset modal inputs
    setNewItemTitle('');
    setNewItemDetails('');
    setNewItemAssignee('');
    setNewItemDeadline('');
    setIsAddingItem(false);
  };

  const handleToggleItemStatus = (itemId: string) => {
    const updated = importantItems.map(item => {
      if (item.id === itemId) {
        const nextStatus: 'pending' | 'in_progress' | 'resolved' = 
          item.status === 'pending' ? 'in_progress' : item.status === 'in_progress' ? 'resolved' : 'pending';
        return { ...item, status: nextStatus };
      }
      return item;
    });
    setImportantItems(updated);
  };

  const handleDeleteItem = (itemId: string) => {
    setImportantItems(importantItems.filter(item => item.id !== itemId));
  };

  const handleInsertItemToNotes = (item: MeetingImportantItem) => {
    const textToInsert = `\n- **[${item.tag}]** ${item.title}${item.details ? ` (${item.details})` : ''}${item.assignee ? ` - Phụ trách: ${item.assignee}` : ''}\n`;
    setNotesText(prev => prev + textToInsert);
  };

  // File Attachment Upload Handler
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsUploadingFile(true);
    const file = files[0];
    const reader = new FileReader();

    reader.onload = (event) => {
      const url = event.target?.result as string;
      const newAttachment: MeetingAttachment = {
        id: 'att_' + Date.now(),
        name: file.name,
        size: file.size,
        type: file.type || 'application/octet-stream',
        url: url,
        uploadedAt: new Date().toISOString(),
        uploadedBy: currentUser.name,
        description: file.type.startsWith('image/') ? 'Hình ảnh lâm sàng đính kèm' : 'Tài liệu báo cáo chuyên môn'
      };

      setAttachments(prev => [newAttachment, ...prev]);
      setIsUploadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    };

    reader.onerror = () => {
      setIsUploadingFile(false);
      alert('Không thể đọc tệp tin. Vui lòng thử lại.');
    };

    if (file.type.startsWith('image/')) {
      reader.readAsDataURL(file);
    } else {
      // For PDF/docs, read as dataURL to simulate stored file preview
      reader.readAsDataURL(file);
    }
  };

  const handleDeleteAttachment = (attId: string) => {
    setAttachments(attachments.filter(a => a.id !== attId));
  };

  const handleInsertAttachmentLink = (att: MeetingAttachment) => {
    if (att.type.startsWith('image/')) {
      insertFormat(`\n![${att.name}](${att.url})\n_${att.description || att.name}_\n`, '');
    } else {
      insertFormat(`\n📎 [Tài liệu đính kèm: ${att.name}](${att.url})\n`, '');
    }
  };

  // Clinical Report Summarization Action
  const handleTriggerSummarizeReports = async () => {
    if (selectedReportDates.length === 0) {
      alert('Vui lòng chọn ít nhất một ngày báo cáo để tóm tắt.');
      return;
    }

    setIsSummarizingReports(true);
    try {
      const res = await fetch('/api/gemini/summarize-reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reportDates: selectedReportDates,
          customInstructions: customSummaryPrompt
        })
      });

      if (res.ok) {
        const data = await res.json();
        setClinicalSummaryText(data.summary);
        if (data.stats) setSummaryStats(data.stats);
        
        // Auto update meeting state
        if (activeMeeting) {
          const updated: Meeting = {
            ...activeMeeting,
            selectedReportDates: selectedReportDates,
            clinicalSummary: data.summary
          };
          await onSaveMeeting(updated);
        }
      } else {
        throw new Error('Sự cố tóm tắt báo cáo.');
      }
    } catch (err) {
      console.error(err);
      alert('Không thể kết nối AI để tóm tắt báo cáo chuyên môn. Vui lòng thử lại.');
    } finally {
      setIsSummarizingReports(false);
    }
  };

  const handleInsertSummaryToNotes = () => {
    if (!clinicalSummaryText) return;
    setNotesText(prev => prev + '\n\n' + clinicalSummaryText);
    setMainTab('notes');
  };

  // AI Meeting Minutes Generation Action
  const handleTriggerGenerateMinutes = async () => {
    if (!activeMeeting) return;
    setIsGeneratingAI(true);

    try {
      const res = await fetch('/api/gemini/generate-minutes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          meetingId: activeMeeting.id,
          notes: notesText,
          tags: meetingTags,
          importantPoints: importantItems,
          attachments: attachments,
          selectedReportDates: selectedReportDates,
          clinicalSummary: clinicalSummaryText
        })
      });

      if (res.ok) {
        const data = await res.json();
        setMinutesDraftText(data.minutes);
        setMainTab('minutes');

        const updated: Meeting = {
          ...activeMeeting,
          notes: notesText,
          tags: meetingTags,
          importantPoints: importantItems,
          attachments: attachments,
          selectedReportDates: selectedReportDates,
          clinicalSummary: clinicalSummaryText,
          minutes: data.minutes,
          minutesDraft: data.minutes,
          status: 'completed'
        };
        await onSaveMeeting(updated);
      } else {
        throw new Error('Lỗi tạo biên bản AI.');
      }
    } catch (err) {
      console.error(err);
      alert('Không thể tạo biên bản AI. Vui lòng thử lại trong giây lát.');
    } finally {
      setIsGeneratingAI(false);
    }
  };

  // Copy helpers
  const handleCopyMinutes = () => {
    navigator.clipboard.writeText(minutesDraftText || activeMeeting?.minutes || '');
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCopySummary = () => {
    navigator.clipboard.writeText(clinicalSummaryText);
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2000);
  };

  // Export to Word document
  const handleExportWord = () => {
    const content = minutesDraftText || activeMeeting?.minutes || '';
    const header = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
    <head><meta charset='utf-8'><title>${activeMeeting?.title}</title>
    <style>body{font-family:Arial,sans-serif;line-height:1.6;} h1,h2,h3{color:#1e293b;}</style></head><body>`;
    const footer = '</body></html>';
    const sourceHTML = header + `<div style="white-space: pre-wrap;">${content.replace(/###/g, '<h3>').replace(/##/g, '<h2>').replace(/#/g, '<h1>')}</div>` + footer;

    const blob = new Blob(['\ufeff', sourceHTML], {
      type: 'application/msword'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Bien_Ban_Giao_Ban_${activeMeeting?.dateTime.split('T')[0]}.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // Print Minutes
  const handlePrintMinutes = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    const content = minutesDraftText || activeMeeting?.minutes || '';
    printWindow.document.write(`
      <html>
        <head>
          <title>${activeMeeting?.title} - In Biên Bản</title>
          <style>
            body { font-family: 'Times New Roman', Times, serif; padding: 40px; line-height: 1.6; color: #111; }
            h1, h2, h3 { text-align: center; margin-bottom: 5px; }
            .header-gov { text-align: center; margin-bottom: 25px; border-bottom: 2px solid #333; padding-bottom: 15px; }
            .content { white-space: pre-wrap; font-size: 14pt; }
            .signatures { margin-top: 50px; display: flex; justify-content: space-between; text-align: center; font-weight: bold; }
          </style>
        </head>
        <body>
          <div class="header-gov">
            <h3>BỆNH VIỆN ĐA KHOA - KHOA CẬN LÂM SÀNG</h3>
            <p><strong>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM<br/>Độc lập - Tự do - Hạnh phúc</strong></p>
          </div>
          <div class="content">${content}</div>
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 500);
  };

  // Create new meeting handler
  const handleCreateMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    const newMeeting: Meeting = {
      id: 'm_' + Date.now(),
      title: formTitle || 'Giao ban chuyên môn khoa Cận lâm sàng',
      dateTime: formDateTime || getCurrentLocalDateTimeString(),
      venue: formVenue,
      chairperson: formChairperson,
      secretary: formSecretary,
      attendees: formAttendees,
      agenda: formAgenda || '1. Đánh giá số liệu chuyên môn\n2. Thảo luận ca bệnh khó\n3. Triển khai kế hoạch trực',
      notes: '',
      tags: ['⚡ Quan trọng'],
      importantPoints: [],
      attachments: [],
      selectedReportDates: reports[0] ? [reports[0].date] : [],
      status: 'scheduled',
      createdBy: currentUser.id
    };

    await onSaveMeeting(newMeeting);
    setSelectedMeetingId(newMeeting.id);
    setMobileView('detail');
    setIsCreating(false);
  };

  // Filtered meetings list
  const filteredMeetings = meetings.filter(m => {
    const matchesSearch = 
      m.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.chairperson.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.venue.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || m.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  // Filtered important points
  const filteredImportantPoints = importantItems.filter(item => {
    if (tagFilter === 'all') return true;
    return item.tag === tagFilter;
  });

  return (
    <div id="meeting-manager-container" className="space-y-4">
      {/* Hidden file input for attachments */}
      <input 
        type="file" 
        ref={fileInputRef} 
        onChange={handleFileUpload} 
        className="hidden" 
        accept="image/*,.pdf,.doc,.docx,.xls,.xlsx"
      />

      {/* Top Banner & Action Controls */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-xl p-3.5 sm:p-4 text-white shadow-md flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="bg-indigo-500/20 text-indigo-300 border border-indigo-400/30 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
              Sổ Giao Ban Số & AI Trợ Lý
            </span>
            <span className="text-slate-400 text-xs">•</span>
            <span className="text-slate-300 text-xs font-medium">Khoa Cận Lâm Sàng</span>
          </div>
          <h2 className="text-base sm:text-lg font-black tracking-tight text-white flex items-center gap-2">
            Quản Lý Họp Giao Ban & Biên Bản Tự Động
          </h2>
          <p className="text-[11px] sm:text-xs text-slate-300 max-w-2xl leading-relaxed">
            Ghi chép sổ tay số, gắn thẻ mục quan trọng, đính kèm tệp tin lâm sàng, đồng bộ tóm tắt báo cáo chuyên môn và tạo dự thảo biên bản tự động bằng Trí tuệ Nhân tạo.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 w-full md:w-auto">
          <button
            type="button"
            id="btn-create-meeting"
            onClick={() => {
              setIsCreating(true);
              setFormTitle('Giao ban khoa Cận lâm sàng ' + new Date().toLocaleDateString('vi-VN'));
              setFormDateTime(getCurrentLocalDateTimeString());
            }}
            className="w-full md:w-auto min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-lg shadow-sm cursor-pointer transition"
          >
            <Plus className="w-4 h-4" /> Lên lịch giao ban mới
          </button>
        </div>
      </div>

      {/* Main Grid: 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        
        {/* Left Column: Meeting List & Filter Sidebar (4 cols) */}
        <div className={`${mobileView === 'list' ? 'block' : 'hidden'} lg:block lg:col-span-4 space-y-3`}>
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-3.5 space-y-3">
            {/* Search & Status Filter */}
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm theo tên cuộc họp, chủ trì..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:bg-white transition"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  className={`px-2.5 py-1.5 rounded-md font-bold transition cursor-pointer ${
                    statusFilter === 'all' ? 'bg-indigo-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Tất cả ({meetings.length})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('scheduled')}
                  className={`px-2.5 py-1.5 rounded-md font-bold transition cursor-pointer ${
                    statusFilter === 'scheduled' ? 'bg-amber-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Chưa họp
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('completed')}
                  className={`px-2.5 py-1.5 rounded-md font-bold transition cursor-pointer ${
                    statusFilter === 'completed' ? 'bg-emerald-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Đã hoàn thành
                </button>
              </div>
            </div>

            {/* Meetings Scrollable List */}
            <div className="space-y-2 max-h-[620px] overflow-y-auto pr-0.5">
              {filteredMeetings.length === 0 ? (
                <div className="text-center py-10 text-slate-400 space-y-1">
                  <Calendar className="w-8 h-8 mx-auto text-slate-300" />
                  <p className="text-xs font-semibold">Không tìm thấy cuộc họp phù hợp</p>
                </div>
              ) : (
                filteredMeetings.map((m) => {
                  const isSelected = m.id === selectedMeetingId;
                  const attCount = m.attachments?.length || 0;
                  const tagCount = m.tags?.length || 0;
                  const impCount = m.importantPoints?.length || 0;

                  return (
                    <div
                      key={m.id}
                      id={`meeting-item-${m.id}`}
                      onClick={() => {
                        setSelectedMeetingId(m.id);
                        setMobileView('detail');
                      }}
                      className={`p-3 rounded-lg border text-left cursor-pointer transition relative group ${
                        isSelected
                          ? 'border-indigo-500 bg-indigo-50/40 shadow-xs'
                          : 'border-slate-200 hover:border-indigo-300 hover:bg-slate-50/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1.5 mb-1">
                        <span className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded ${
                          m.status === 'completed' 
                            ? 'bg-emerald-100 text-emerald-800' 
                            : 'bg-amber-100 text-amber-800'
                        }`}>
                          {m.status === 'completed' ? '✓ Đã ký duyệt' : '⏳ Chuẩn bị họp'}
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono flex items-center gap-1">
                          <Clock className="w-3 h-3 text-slate-400" />
                          {m.dateTime.replace('T', ' ')}
                        </span>
                      </div>

                      <h4 className={`text-xs font-bold leading-snug line-clamp-1 ${
                        isSelected ? 'text-indigo-950 font-black' : 'text-slate-800'
                      }`}>
                        {m.title}
                      </h4>

                      <div className="mt-1.5 flex items-center justify-between text-[10.5px] text-slate-500">
                        <span className="flex items-center gap-1 truncate">
                          <UserIcon className="w-3 h-3 text-slate-400 shrink-0" />
                          {m.chairperson}
                        </span>
                        <span className="flex items-center gap-1 text-[9.5px] text-slate-400 truncate">
                          <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                          {m.venue.replace('Phòng hội chẩn', 'HC')}
                        </span>
                      </div>

                      {/* Badges for Tags, Important Items, Attachments */}
                      <div className="mt-2 pt-2 border-t border-slate-100 flex items-center gap-2 text-[9.5px]">
                        {tagCount > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-indigo-700 bg-indigo-100/60 px-1.5 py-0.5 rounded font-bold">
                            <Tag className="w-2.5 h-2.5" /> {tagCount} thẻ
                          </span>
                        )}
                        {impCount > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-amber-700 bg-amber-100/60 px-1.5 py-0.5 rounded font-bold">
                            <AlertTriangle className="w-2.5 h-2.5" /> {impCount} mục quan trọng
                          </span>
                        )}
                        {attCount > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded font-bold">
                            <Paperclip className="w-2.5 h-2.5" /> {attCount} tệp
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Active Meeting Detail & Multi-tab Workstation (8 cols) */}
        <div className={`${mobileView === 'detail' ? 'block' : 'hidden'} lg:block lg:col-span-8 space-y-3`}>
          <button
            type="button"
            onClick={() => setMobileView('list')}
            className="lg:hidden w-full min-h-[42px] flex items-center justify-center gap-1.5 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-black text-indigo-700 shadow-xs active:scale-99 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            Quay lại danh sách cuộc họp ({meetings.length})
          </button>
          {activeMeeting ? (
            <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs flex flex-col overflow-hidden">
              
              {/* Meeting Header Bar */}
              <div className="p-3.5 sm:p-4 border-b border-slate-100 bg-gradient-to-b from-slate-50/50 to-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-black text-slate-900">
                      {activeMeeting.title}
                    </h3>
                    <span className={`text-[9.5px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                      activeMeeting.status === 'completed'
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        : 'bg-amber-100 text-amber-800 border border-amber-200'
                    }`}>
                      {activeMeeting.status === 'completed' ? 'Biên bản đã duyệt' : 'Chưa duyệt'}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-xs text-slate-500 flex-wrap">
                    <span className="flex items-center gap-1 font-mono text-[11px]">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      {activeMeeting.dateTime.replace('T', ' ')}
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      {activeMeeting.venue}
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <UserIcon className="w-3.5 h-3.5 text-indigo-500" />
                      Chủ trì: <strong className="text-slate-700">{activeMeeting.chairperson}</strong>
                    </span>
                    <span>•</span>
                    <span>Thư ký: <strong className="text-slate-700">{activeMeeting.secretary}</strong></span>
                  </div>
                </div>

                {/* Header Action Tools */}
                <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={handlePrintMinutes}
                    title="In ấn biên bản chính thức"
                    className="p-1.5 text-slate-600 hover:text-indigo-700 hover:bg-indigo-50 border border-slate-200 rounded-lg cursor-pointer transition text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Printer className="w-3.5 h-3.5" /> In
                  </button>

                  <button
                    type="button"
                    onClick={handleExportWord}
                    title="Xuất tệp tin Word (.doc)"
                    className="p-1.5 text-slate-600 hover:text-indigo-700 hover:bg-indigo-50 border border-slate-200 rounded-lg cursor-pointer transition text-xs font-bold inline-flex items-center gap-1"
                  >
                    <FileDown className="w-3.5 h-3.5" /> Word
                  </button>

                  {perms.canDeleteMeeting && (
                    <button
                      type="button"
                      onClick={() => setShowDeleteConfirm(true)}
                      className="p-1.5 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg cursor-pointer transition"
                      title="Xóa phiên họp này"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Main Sub-Navigation Tabs */}
              <div className="flex items-center overflow-x-auto no-scrollbar whitespace-nowrap border-b border-slate-200 bg-slate-50/70 px-2 sm:px-4 pt-1 gap-1 text-xs">
                <button
                  type="button"
                  id="tab-notes-trigger"
                  onClick={() => setMainTab('notes')}
                  className={`shrink-0 min-h-[40px] px-3 sm:px-3.5 py-2 font-bold cursor-pointer transition border-b-2 flex items-center gap-1.5 ${
                    mainTab === 'notes'
                      ? 'border-indigo-600 text-indigo-700 bg-white rounded-t-lg shadow-2xs'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <PenTool className="w-3.5 h-3.5" />
                  Ghi chú số & Gắn thẻ ({importantItems.length})
                </button>

                <button
                  type="button"
                  id="tab-reports-trigger"
                  onClick={() => setMainTab('reports_summary')}
                  className={`shrink-0 min-h-[40px] px-3 sm:px-3.5 py-2 font-bold cursor-pointer transition border-b-2 flex items-center gap-1.5 ${
                    mainTab === 'reports_summary'
                      ? 'border-indigo-600 text-indigo-700 bg-white rounded-t-lg shadow-2xs'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  Tóm tắt Báo cáo ({selectedReportDates.length} ngày)
                </button>

                <button
                  type="button"
                  id="tab-minutes-trigger"
                  onClick={() => setMainTab('minutes')}
                  className={`shrink-0 min-h-[40px] px-3 sm:px-3.5 py-2 font-bold cursor-pointer transition border-b-2 flex items-center gap-1.5 ${
                    mainTab === 'minutes'
                      ? 'border-indigo-600 text-indigo-700 bg-white rounded-t-lg shadow-2xs'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  Dự thảo Biên bản AI
                  {activeMeeting.minutes && (
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  )}
                </button>
              </div>

              {/* Tab 1: Digital Notes & Tagging & Attachments */}
              {mainTab === 'notes' && (
                <div className="p-3 sm:p-4 space-y-4">
                  
                  {/* Tagging & Important Items Section */}
                  <div className="bg-slate-50/70 border border-slate-200/80 rounded-xl p-3 space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-1.5">
                        <Tag className="w-4 h-4 text-indigo-600" />
                        <h4 className="text-xs font-black text-slate-800 uppercase tracking-wide">
                          Gắn Thẻ & Các Mục Quan Trọng Trong Cuộc Họp
                        </h4>
                      </div>

                      {perms.canSaveNotes && (
                        <button
                          type="button"
                          onClick={() => setIsAddingItem(true)}
                          className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md text-[10.5px] font-bold shadow-xs cursor-pointer inline-flex items-center gap-1 transition"
                        >
                          <Plus className="w-3 h-3" /> + Thêm mục quan trọng
                        </button>
                      )}
                    </div>

                    {/* Preset Tag selector pills */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[10px] font-bold text-slate-400 mr-1">Thẻ nhanh:</span>
                      {PRESET_TAGS.map((t, idx) => {
                        const isAttached = meetingTags.includes(t.label);
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => handleToggleTag(t.label)}
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border transition cursor-pointer ${
                              isAttached
                                ? `${t.color} font-black shadow-xs`
                                : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300'
                            }`}
                          >
                            {isAttached ? '✓ ' : '+ '}{t.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Tagged Important Items List */}
                    {importantItems.length > 0 && (
                      <div className="space-y-2 pt-2 border-t border-slate-200/60">
                        <div className="flex items-center justify-between text-[10px] text-slate-500 font-bold">
                          <span>Danh sách mục cần theo dõi ({importantItems.length}):</span>
                          <div className="flex items-center gap-1">
                            <span className="font-normal text-slate-400">Lọc thẻ:</span>
                            <select
                              value={tagFilter}
                              onChange={(e) => setTagFilter(e.target.value)}
                              className="bg-white border border-slate-200 rounded px-1.5 py-0.5 text-[10px]"
                            >
                              <option value="all">Tất cả thẻ</option>
                              {PRESET_TAGS.map((pt, i) => (
                                <option key={i} value={pt.label}>{pt.label}</option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          {filteredImportantPoints.map((item) => (
                            <div
                              key={item.id}
                              className={`p-2.5 rounded-lg border transition text-left flex flex-col justify-between ${
                                item.status === 'resolved'
                                  ? 'bg-emerald-50/40 border-emerald-200 opacity-80'
                                  : item.priority === 'high'
                                  ? 'bg-amber-50/50 border-amber-200'
                                  : 'bg-white border-slate-200'
                              }`}
                            >
                              <div className="space-y-1">
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700 shadow-2xs">
                                    {item.tag}
                                  </span>
                                  <span className={`text-[8.5px] font-extrabold uppercase px-1.5 py-0.2 rounded ${
                                    item.priority === 'high'
                                      ? 'bg-rose-100 text-rose-800'
                                      : item.priority === 'medium'
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-slate-100 text-slate-700'
                                  }`}>
                                    {item.priority === 'high' ? 'Khẩn' : item.priority === 'medium' ? 'Ưu tiên' : 'Thường'}
                                  </span>
                                </div>

                                <h5 className={`text-xs font-bold ${item.status === 'resolved' ? 'line-through text-slate-500' : 'text-slate-900'}`}>
                                  {item.title}
                                </h5>

                                {item.details && (
                                  <p className="text-[10.5px] text-slate-600 leading-snug">
                                    {item.details}
                                  </p>
                                )}
                              </div>

                              <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[9.5px] text-slate-500">
                                <div>
                                  {item.assignee && (
                                    <span className="font-semibold text-indigo-700">Phụ trách: {item.assignee}</span>
                                  )}
                                  {item.deadline && (
                                    <span className="text-slate-400 ml-1.5">Hạn: {item.deadline}</span>
                                  )}
                                </div>

                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleToggleItemStatus(item.id)}
                                    className={`px-1.5 py-0.5 rounded font-bold cursor-pointer transition ${
                                      item.status === 'resolved'
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                    }`}
                                    title="Thay đổi trạng thái"
                                  >
                                    {item.status === 'resolved' ? '✓ Đã xong' : item.status === 'in_progress' ? 'Đang làm' : 'Chờ xử lý'}
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleInsertItemToNotes(item)}
                                    title="Chèn mục này vào sổ ghi chú"
                                    className="p-1 text-slate-400 hover:text-indigo-600 hover:bg-slate-100 rounded"
                                  >
                                    <Share2 className="w-3 h-3" />
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleDeleteItem(item.id)}
                                    title="Xóa mục này"
                                    className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Add Important Item Modal */}
                  {isAddingItem && (
                    <div className="bg-indigo-50/50 border border-indigo-200 rounded-xl p-3.5 space-y-3">
                      <div className="flex items-center justify-between border-b border-indigo-100 pb-2">
                        <span className="text-xs font-black text-indigo-950 uppercase">
                          + Thêm Mục Quan Trọng / Nhiệm Vụ Giao Ban
                        </span>
                        <button
                          type="button"
                          onClick={() => setIsAddingItem(false)}
                          className="text-slate-400 hover:text-slate-600"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                            Tiêu đề nhiệm vụ / Sự cố / Quyết định *
                          </label>
                          <input
                            type="text"
                            value={newItemTitle}
                            onChange={(e) => setNewItemTitle(e.target.value)}
                            placeholder="Ví dụ: Bổ sung 200 kit Clotest cho phòng nội soi..."
                            className="w-full p-2 border border-slate-200 rounded-lg bg-white focus:ring-1 focus:ring-indigo-500 font-bold"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                            Gắn thẻ chuyên môn
                          </label>
                          <select
                            value={newItemTag}
                            onChange={(e) => setNewItemTag(e.target.value)}
                            className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                          >
                            {PRESET_TAGS.map((t, idx) => (
                              <option key={idx} value={t.label}>{t.label}</option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                            Mức độ ưu tiên
                          </label>
                          <select
                            value={newItemPriority}
                            onChange={(e) => setNewItemPriority(e.target.value as any)}
                            className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                          >
                            <option value="high">🚨 Khẩn cấp / Cao</option>
                            <option value="medium">⚡ Trung bình / Ưu tiên</option>
                            <option value="normal">📋 Bình thường</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                            Bác sĩ / Kỹ thuật viên phụ trách
                          </label>
                          <input
                            type="text"
                            value={newItemAssignee}
                            onChange={(e) => setNewItemAssignee(e.target.value)}
                            placeholder="Ví dụ: BS. Trần Thị Mai"
                            className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                            Hạn hoàn thành (Deadline)
                          </label>
                          <input
                            type="date"
                            value={newItemDeadline}
                            onChange={(e) => setNewItemDeadline(e.target.value)}
                            className="w-full p-2 border border-slate-200 rounded-lg bg-white font-mono"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                            Mô tả chi tiết giải pháp / phương án thực hiện
                          </label>
                          <textarea
                            value={newItemDetails}
                            onChange={(e) => setNewItemDetails(e.target.value)}
                            rows={2}
                            placeholder="Ghi chú chi tiết thêm nếu có..."
                            className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setIsAddingItem(false)}
                          className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-bold text-xs"
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          onClick={handleAddImportantItem}
                          disabled={!newItemTitle.trim()}
                          className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg font-bold text-xs shadow-xs"
                        >
                          Lưu vào danh mục
                        </button>
                      </div>
                    </div>
                  )}

                  {/* File Attachment Upload & Grid Section */}
                  <div className="bg-slate-50/70 border border-slate-200/80 rounded-xl p-3 space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-1.5">
                        <Paperclip className="w-4 h-4 text-indigo-600" />
                        <h4 className="text-xs font-black text-slate-800 uppercase tracking-wide">
                          Tệp Tin & Hình Ảnh Lâm Sàng Đính Kèm ({attachments.length})
                        </h4>
                      </div>

                      {perms.canSaveNotes && (
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={isUploadingFile}
                          className="px-2.5 py-1 bg-white hover:bg-slate-100 text-indigo-700 border border-indigo-200 rounded-md text-[10.5px] font-bold shadow-xs cursor-pointer inline-flex items-center gap-1 transition"
                        >
                          <Upload className="w-3 h-3" /> Đính kèm tệp tin / ảnh
                        </button>
                      )}
                    </div>

                    {attachments.length === 0 ? (
                      <div
                        onClick={() => fileInputRef.current?.click()}
                        className="border-2 border-dashed border-slate-200 hover:border-indigo-400 rounded-lg p-4 text-center cursor-pointer transition bg-white/50 space-y-1"
                      >
                        <Upload className="w-5 h-5 mx-auto text-slate-400" />
                        <p className="text-xs font-bold text-slate-600">Kéo thả hoặc nhấp để tải lên tài liệu / hình ảnh y khoa</p>
                        <p className="text-[10px] text-slate-400">Hỗ trợ: Hình ảnh siêu âm (JPG/PNG), Báo cáo PDF, Nhật ký Excel, Tài liệu Word</p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {attachments.map((att) => {
                          const isImage = att.type.startsWith('image/');
                          return (
                            <div
                              key={att.id}
                              className="p-2 bg-white border border-slate-200 rounded-lg flex items-start gap-2.5 shadow-2xs group relative"
                            >
                              {isImage ? (
                                <div
                                  onClick={() => setPreviewAttachment(att)}
                                  className="w-12 h-12 rounded bg-slate-100 overflow-hidden shrink-0 cursor-pointer border border-slate-200"
                                >
                                  <img referrerPolicy="no-referrer" src={att.url} alt={att.name} className="w-full h-full object-cover group-hover:scale-105 transition" />
                                </div>
                              ) : (
                                <div className="w-12 h-12 rounded bg-indigo-50 border border-indigo-100 flex items-center justify-center shrink-0 text-indigo-600">
                                  <FileSpreadsheet className="w-6 h-6" />
                                </div>
                              )}

                              <div className="flex-1 min-w-0 space-y-0.5">
                                <h6 className="text-[11px] font-bold text-slate-800 truncate" title={att.name}>
                                  {att.name}
                                </h6>
                                <p className="text-[9.5px] text-slate-400">
                                  {(att.size / 1024).toFixed(1)} KB • {att.uploadedBy || 'Y bác sĩ'}
                                </p>
                                {att.description && (
                                  <p className="text-[9.5px] text-slate-500 truncate italic">
                                    {att.description}
                                  </p>
                                )}

                                <div className="flex items-center gap-2 pt-1 text-[9.5px]">
                                  {isImage && (
                                    <button
                                      type="button"
                                      onClick={() => setPreviewAttachment(att)}
                                      className="text-indigo-600 font-bold hover:underline inline-flex items-center gap-0.5"
                                    >
                                      <Eye className="w-2.5 h-2.5" /> Xem
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleInsertAttachmentLink(att)}
                                    className="text-indigo-600 font-bold hover:underline inline-flex items-center gap-0.5"
                                  >
                                    <PenTool className="w-2.5 h-2.5" /> Chèn vào ghi chú
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteAttachment(att.id)}
                                    className="text-rose-600 hover:text-rose-800 ml-auto"
                                    title="Xóa tệp này"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Digital Notes Editor & Markdown Preview */}
                  <div className="space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <PenTool className="w-4 h-4 text-indigo-600" />
                        <h4 className="text-xs font-black text-slate-800 uppercase tracking-wide">
                          Sổ Tay Ghi Chép Số (Markdown Editor)
                        </h4>
                      </div>

                      {/* View mode toggle */}
                      <div className="flex self-start sm:self-auto rounded-lg p-0.5 bg-slate-100 border border-slate-200 text-xs">
                        <button
                          type="button"
                          onClick={() => setEditorTab('soanthao')}
                          className={`font-bold px-2.5 py-1.5 rounded cursor-pointer transition ${
                            editorTab === 'soanthao' ? 'bg-white shadow-xs text-indigo-700' : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          Bảng soạn thảo
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditorTab('xemtruoc')}
                          className={`font-bold px-2.5 py-1.5 rounded cursor-pointer transition ${
                            editorTab === 'xemtruoc' ? 'bg-white shadow-xs text-indigo-700' : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          Bản xem trước
                        </button>
                      </div>
                    </div>

                    {editorTab === 'soanthao' ? (
                      <div className="flex flex-col space-y-2">
                        {/* Formatting Toolbar */}
                        <div className="p-1.5 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center gap-1 text-slate-600 relative select-none">
                          <button
                            type="button"
                            onClick={() => insertFormat('**', '**')}
                            disabled={!perms.canSaveNotes}
                            className="p-1 hover:bg-white hover:text-indigo-600 rounded cursor-pointer border border-transparent hover:border-slate-200"
                            title="In đậm (CTRL+B)"
                          >
                            <Bold className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => insertFormat('*', '*')}
                            disabled={!perms.canSaveNotes}
                            className="p-1 hover:bg-white hover:text-indigo-600 rounded cursor-pointer border border-transparent hover:border-slate-200"
                            title="In nghiêng (CTRL+I)"
                          >
                            <Italic className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => insertFormat('<u>', '</u>')}
                            disabled={!perms.canSaveNotes}
                            className="p-1 hover:bg-white hover:text-indigo-600 rounded cursor-pointer border border-transparent hover:border-slate-200"
                            title="Gạch chân"
                          >
                            <Underline className="w-3.5 h-3.5" />
                          </button>

                          <div className="h-4 w-px bg-slate-200 mx-0.5" />

                          <button
                            type="button"
                            onClick={() => insertFormat('\n# ', '')}
                            disabled={!perms.canSaveNotes}
                            className="p-1 hover:bg-white hover:text-indigo-600 rounded font-bold text-[10px]"
                            title="Tiêu đề H1"
                          >
                            H1
                          </button>
                          <button
                            type="button"
                            onClick={() => insertFormat('\n## ', '')}
                            disabled={!perms.canSaveNotes}
                            className="p-1 hover:bg-white hover:text-indigo-600 rounded font-bold text-[10px]"
                            title="Tiêu đề H2"
                          >
                            H2
                          </button>

                          <div className="h-4 w-px bg-slate-200 mx-0.5" />

                          <button
                            type="button"
                            onClick={() => insertFormat('\n- [ ] ', '')}
                            disabled={!perms.canSaveNotes}
                            className="p-1 hover:bg-white hover:text-indigo-600 rounded flex items-center gap-0.5 text-[9px] font-bold text-emerald-700"
                            title="Checklist nhiệm vụ"
                          >
                            <CheckSquare className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Checklist</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => insertFormat('\n- ', '')}
                            disabled={!perms.canSaveNotes}
                            className="p-1 hover:bg-white hover:text-indigo-600 rounded"
                            title="Gạch đầu dòng"
                          >
                            <List className="w-3.5 h-3.5" />
                          </button>

                          <div className="h-4 w-px bg-slate-200 mx-0.5" />

                          {/* Quick Medical Templates */}
                          <div className="relative">
                            <button
                              type="button"
                              disabled={!perms.canSaveNotes}
                              onClick={() => {
                                setShowTemplateMenu(!showTemplateMenu);
                                setShowImagePresets(false);
                              }}
                              className="px-2 py-1 text-[9px] font-extrabold uppercase bg-slate-100 hover:bg-white text-indigo-700 rounded border border-slate-200 inline-flex items-center gap-0.5 cursor-pointer"
                            >
                              Mẫu Y Khoa <ChevronDown className="w-2.5 h-2.5" />
                            </button>

                            {showTemplateMenu && (
                              <div className="absolute top-8 left-0 z-30 w-64 max-w-[calc(100vw-3rem)] bg-white border border-slate-200 rounded-lg shadow-xl p-1 space-y-1">
                                <div className="p-1 text-[8.5px] font-extrabold uppercase text-slate-400 border-b border-slate-100">
                                  Chọn mẫu chuyên môn
                                </div>
                                {MEDICAL_CHECKLIST_TEMPLATES.map((tpl, i) => (
                                  <button
                                    key={i}
                                    type="button"
                                    onClick={() => {
                                      insertFormat(tpl.text, '');
                                      setShowTemplateMenu(false);
                                    }}
                                    className="w-full text-left p-1.5 hover:bg-indigo-50 text-[10.5px] font-semibold text-slate-700 rounded transition block truncate"
                                  >
                                    {tpl.title}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Clinical Preset Images */}
                          <div className="relative">
                            <button
                              type="button"
                              disabled={!perms.canSaveNotes}
                              onClick={() => {
                                setShowImagePresets(!showImagePresets);
                                setShowTemplateMenu(false);
                              }}
                              className="px-2 py-1 text-[9px] font-extrabold uppercase bg-amber-50 hover:bg-amber-100 text-amber-800 rounded border border-amber-200 inline-flex items-center gap-0.5 cursor-pointer"
                            >
                              <ImageIcon className="w-3 h-3 text-amber-600" /> Chèn ảnh y khoa <ChevronDown className="w-2.5 h-2.5" />
                            </button>

                            {showImagePresets && (
                              <div className="absolute top-8 right-0 sm:right-auto sm:left-0 z-30 w-72 max-w-[calc(100vw-3rem)] bg-white border border-slate-200 rounded-lg shadow-xl p-2.5 space-y-2 max-h-80 overflow-y-auto">
                                <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                                  <span className="text-[9px] font-extrabold uppercase text-slate-500">Chèn Ảnh Cận Lâm Sàng</span>
                                  <button type="button" onClick={() => setShowImagePresets(false)}><X className="w-3 h-3" /></button>
                                </div>
                                <div className="grid grid-cols-2 gap-1.5">
                                  {MEDICAL_IMAGE_PRESETS.map((img, index) => (
                                    <div
                                      key={index}
                                      onClick={() => {
                                        insertFormat(`\n![${img.name}](${img.url})\n_${img.desc}_\n`, '');
                                        setShowImagePresets(false);
                                      }}
                                      className="border border-slate-200 rounded p-1 hover:border-indigo-500 hover:bg-indigo-50/20 cursor-pointer transition flex flex-col text-left space-y-1"
                                    >
                                      <img referrerPolicy="no-referrer" src={img.url} alt={img.name} className="w-full h-12 object-cover rounded" />
                                      <span className="text-[8.5px] font-bold text-slate-800 truncate">{img.name.replace('🖼️ ', '')}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Textarea */}
                        <textarea
                          id="digital-notes-textarea"
                          value={notesText}
                          onKeyDown={handleKeyDown}
                          onChange={(e) => setNotesText(e.target.value)}
                          disabled={!perms.canSaveNotes}
                          placeholder={
                            perms.canSaveNotes
                              ? "Nhập ghi chú diễn biến cuộc họp, các ca bệnh khó, ý kiến của bác sĩ/kỹ thuật viên, quyết định của trưởng khoa..."
                              : "Bạn không có quyền sửa sổ tay ghi chép này."
                          }
                          className="w-full border border-slate-200 rounded-lg p-3 text-sm sm:text-xs focus:ring-1 focus:ring-indigo-500 focus:outline-none min-h-[200px] sm:min-h-[220px] leading-relaxed resize-none bg-white font-sans"
                        />

                        {/* Save Notes Button */}
                        {perms.canSaveNotes && (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                            <div className="text-[10px] text-slate-400 italic hidden sm:block">
                              Mẹo: Bấm <strong>CTRL + S</strong> để lưu nhanh ghi chú bất kỳ lúc nào.
                            </div>

                            <button
                              type="button"
                              onClick={handleSaveAllNotes}
                              className={`w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg font-bold text-xs transition cursor-pointer border shadow-xs ${
                                notesSavedSuccess 
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300' 
                                  : 'bg-indigo-600 hover:bg-indigo-700 text-white border-transparent'
                              }`}
                            >
                              <Save className="w-3.5 h-3.5" />
                              {notesSavedSuccess ? '✓ Đã lưu thành công!' : 'Lưu Sổ Ghi Chú'}
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="border border-slate-200 rounded-lg p-4 bg-white overflow-y-auto max-h-[360px] shadow-inner text-slate-800 text-xs leading-relaxed markdown-container select-text">
                        {notesText ? (
                          <MarkdownRenderer content={notesText} />
                        ) : (
                          <div className="text-center py-12 text-slate-400 space-y-1">
                            <PenTool className="w-6 h-6 mx-auto text-slate-300" />
                            <p className="text-xs font-bold">Chưa có ghi chép nào</p>
                            <p className="text-[10px]">Chuyển sang tab 'Bảng soạn thảo' để bắt đầu ghi chú.</p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                </div>
              )}

              {/* Tab 2: Daily Clinical Reports Summarizer Module */}
              {mainTab === 'reports_summary' && (
                <div className="p-3 sm:p-4 space-y-4">
                  <div className="bg-indigo-50/40 border border-indigo-200/80 rounded-xl p-3 sm:p-3.5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <BarChart3 className="w-4 h-4 text-indigo-700 shrink-0" />
                          <h4 className="text-xs font-black text-indigo-950 uppercase tracking-wide">
                            Module Tóm Tắt Báo Cáo Chuyên Môn Cận Lâm Sàng
                          </h4>
                        </div>
                        <p className="text-[11px] text-slate-600">
                          Chọn các ngày báo cáo thực tế trong tháng để Trí tuệ Nhân tạo Gemini phân tích khối lượng công việc, tỷ trọng BHYT vs Dịch vụ, và chỉ ra các điểm bất thường.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={handleTriggerSummarizeReports}
                        disabled={isSummarizingReports || selectedReportDates.length === 0}
                        className="w-full sm:w-auto min-h-[42px] px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs rounded-lg shadow-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition shrink-0"
                      >
                        {isSummarizingReports ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            Đang phân tích số liệu...
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                            Tóm tắt chuyên môn bằng AI
                          </>
                        )}
                      </button>
                    </div>

                    {/* Report Date Checkbox Selector */}
                    <div className="space-y-1.5 pt-2 border-t border-indigo-100">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[10px] font-bold text-slate-500">
                        <span>Chọn ngày báo cáo ({selectedReportDates.length}/{reports.length} ngày):</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedReportDates(reports.slice(0, 7).map(r => r.date))}
                            className="text-indigo-600 hover:underline"
                          >
                            Chọn 7 ngày gần nhất
                          </button>
                          <span>•</span>
                          <button
                            type="button"
                            onClick={() => setSelectedReportDates(reports.map(r => r.date))}
                            className="text-indigo-600 hover:underline"
                          >
                            Chọn tất cả
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-1 bg-white border border-slate-200 rounded-lg">
                        {reports.map((rep) => {
                          const isChecked = selectedReportDates.includes(rep.date);
                          let dayTotal = 0;
                          (rep.items || []).forEach(it => dayTotal += (it.bh || 0) + (it.nd || 0));

                          return (
                            <label
                              key={rep.date}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10.5px] border cursor-pointer select-none transition ${
                                isChecked
                                  ? 'bg-indigo-50 border-indigo-300 text-indigo-900 font-bold'
                                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedReportDates([...selectedReportDates, rep.date]);
                                  } else {
                                    setSelectedReportDates(selectedReportDates.filter(d => d !== rep.date));
                                  }
                                }}
                                className="w-3.5 h-3.5 rounded text-indigo-600 focus:ring-0"
                              />
                              <span>Ngày {rep.date}</span>
                              <span className="text-[9px] text-slate-400">({dayTotal} ca)</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Summary Display Card */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-xs font-black text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                        <FileText className="w-4 h-4 text-emerald-600" />
                        Bản Tóm Tắt Chuyên Môn Tự Động
                      </h4>

                      {clinicalSummaryText && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleCopySummary}
                            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10.5px] font-bold rounded cursor-pointer transition inline-flex items-center gap-1"
                          >
                            {copiedSummary ? <Check className="w-3 h-3 text-emerald-600" /> : <ClipboardCopy className="w-3 h-3" />}
                            {copiedSummary ? 'Đã sao chép' : 'Sao chép'}
                          </button>

                          <button
                            type="button"
                            onClick={handleInsertSummaryToNotes}
                            className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[10.5px] font-bold rounded cursor-pointer transition inline-flex items-center gap-1"
                          >
                            <PenTool className="w-3 h-3" /> Chèn vào Sổ ghi chú
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="border border-slate-200 bg-white rounded-xl p-4 min-h-[260px] shadow-inner text-slate-800 text-xs leading-relaxed markdown-container">
                      {clinicalSummaryText ? (
                        <MarkdownRenderer content={clinicalSummaryText} />
                      ) : (
                        <div className="text-center py-16 text-slate-400 space-y-2 select-none">
                          <BarChart3 className="w-8 h-8 mx-auto text-slate-300" />
                          <p className="text-xs font-bold text-slate-600">Chưa có bản tóm tắt báo cáo chuyên môn</p>
                          <p className="text-[11px] text-slate-400 max-w-md mx-auto">
                            Hãy tích chọn các ngày báo cáo ở khung trên và bấm nút "Tóm tắt chuyên môn bằng AI" để hệ thống tự động bóc tách số liệu chuyên khoa.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 3: Auto-Draft Meeting Minutes AI Module */}
              {mainTab === 'minutes' && (
                <div className="p-3 sm:p-4 space-y-4">
                  {/* Top Action Bar */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gradient-to-r from-indigo-50 via-slate-50 to-indigo-50/40 p-3.5 rounded-xl border border-indigo-100">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-amber-500 animate-pulse shrink-0" />
                        <h4 className="text-xs font-black text-indigo-950 uppercase tracking-wide">
                          Dự Thảo Biên Bản Giao Ban Bệnh Viện Tự Động
                        </h4>
                      </div>
                      <p className="text-[11px] text-slate-600">
                        Tổng hợp toàn diện từ Sổ ghi chép số, các mục quan trọng đã gắn thẻ, tệp đính kèm và báo cáo chuyên môn.
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={handleTriggerGenerateMinutes}
                        disabled={isGeneratingAI}
                        className="w-full sm:w-auto min-h-[42px] px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs rounded-lg shadow-sm cursor-pointer transition inline-flex items-center justify-center gap-1.5"
                      >
                        {isGeneratingAI ? (
                          <>
                            <Cpu className="w-3.5 h-3.5 animate-spin text-amber-300" />
                            AI đang soạn thảo biên bản...
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                            {minutesDraftText ? 'Tạo lại dự thảo AI' : 'Tạo Dự thảo Biên bản AI'}
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Dual Mode View: Formatted Official Document vs Editable Draft */}
                  <div className="space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex overflow-x-auto no-scrollbar rounded-lg p-0.5 bg-slate-100 border border-slate-200 text-[11px] sm:text-xs">
                        <button
                          type="button"
                          onClick={() => setMinutesViewMode('preview')}
                          className={`shrink-0 font-bold px-2.5 sm:px-3 py-1.5 rounded cursor-pointer transition ${
                            minutesViewMode === 'preview' ? 'bg-white shadow-xs text-indigo-700' : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          📄 Bản Hoàn Chỉnh
                        </button>
                        <button
                          type="button"
                          onClick={() => setMinutesViewMode('edit')}
                          className={`shrink-0 font-bold px-2.5 sm:px-3 py-1.5 rounded cursor-pointer transition ${
                            minutesViewMode === 'edit' ? 'bg-white shadow-xs text-indigo-700' : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          ✏️ Hiệu Đính Dự Thảo
                        </button>
                      </div>

                      {minutesDraftText && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleCopyMinutes}
                            className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10.5px] font-bold rounded cursor-pointer transition inline-flex items-center gap-1"
                          >
                            {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <ClipboardCopy className="w-3 h-3" />}
                            {copied ? 'Đã sao chép' : 'Sao chép biên bản'}
                          </button>
                        </div>
                      )}
                    </div>

                    {minutesViewMode === 'preview' ? (
                      <div className="border border-slate-200 bg-white rounded-xl p-3.5 sm:p-5 min-h-[320px] sm:min-h-[360px] shadow-sm text-slate-800 text-xs leading-relaxed markdown-container font-serif select-text">
                        {minutesDraftText || activeMeeting.minutes ? (
                          <div className="space-y-4">
                            {/* Official Vietnamese Hospital Header layout */}
                            <div className="border-b-2 border-slate-800 pb-3 text-center space-y-1">
                              <div className="flex flex-col sm:flex-row justify-between items-center sm:items-start gap-2 text-[10px] font-sans font-bold text-slate-600 uppercase text-center sm:text-left">
                                <div>
                                  <p>BỆNH VIỆN ĐA KHOA</p>
                                  <p className="font-black text-slate-900">KHOA CẬN LÂM SÀNG</p>
                                </div>
                                <div className="sm:text-right">
                                  <p>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
                                  <p className="text-[9px] lowercase font-normal italic">Độc lập - Tự do - Hạnh phúc</p>
                                </div>
                              </div>
                            </div>

                            <MarkdownRenderer content={minutesDraftText || activeMeeting.minutes || ''} />

                            {/* Signatures footer */}
                            <div className="pt-8 border-t border-slate-200 grid grid-cols-2 text-center text-xs font-sans font-bold">
                              <div className="space-y-12">
                                <p className="uppercase text-slate-600 text-[11px]">THƯ KÝ LẬP BIÊN BẢN</p>
                                <p className="text-slate-900">{activeMeeting.secretary}</p>
                              </div>
                              <div className="space-y-12">
                                <p className="uppercase text-slate-600 text-[11px]">CHỦ TRÌ PHIÊN HỌP / TRƯỞNG KHOA</p>
                                <p className="text-slate-900">{activeMeeting.chairperson}</p>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="text-center py-20 text-slate-400 space-y-2 select-none font-sans">
                            <Cpu className="w-8 h-8 mx-auto text-slate-300" />
                            <p className="text-xs font-bold text-slate-600">Chưa có dự thảo biên bản giao ban</p>
                            <p className="text-[11px] text-slate-400 max-w-md mx-auto">
                              Bấm nút "Tạo Dự thảo Biên bản AI" ở trên để AI tự động kết nối dữ liệu từ Sổ ghi chép số và Báo cáo chuyên môn thành văn bản hành chính hoàn chỉnh.
                            </p>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <textarea
                          value={minutesDraftText}
                          onChange={(e) => setMinutesDraftText(e.target.value)}
                          rows={16}
                          placeholder="Nội dung biên bản cuộc họp có thể chỉnh sửa trực tiếp tại đây..."
                          className="w-full border border-slate-200 rounded-xl p-3.5 text-xs focus:ring-1 focus:ring-indigo-500 focus:outline-none leading-relaxed font-mono bg-white"
                        />
                        {perms.canSaveNotes && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={handleSaveAllNotes}
                              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-lg shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Save className="w-3.5 h-3.5" /> Lưu bản hiệu đính
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

            </div>
          ) : (
            <div className="bg-white p-8 rounded-xl border border-slate-200 text-center text-slate-400 py-28 flex flex-col items-center gap-2 shadow-xs">
              <Calendar className="w-10 h-10 text-slate-300" />
              <h5 className="text-xs font-bold text-slate-600 uppercase">ỨNG DỤNG QUẢN LÝ GIAO BAN KHOA</h5>
              <p className="text-[11px] text-slate-400">Hãy chọn một phiên giao ban bên trái hoặc tạo lịch họp mới.</p>
            </div>
          )}
        </div>

      </div>

      {/* Attachment Image Lightbox / Modal */}
      {previewAttachment && (
        <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full overflow-hidden border border-slate-200">
            <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h4 className="text-xs font-black text-slate-900 truncate">{previewAttachment.name}</h4>
                <p className="text-[10px] text-slate-400">Nạp bởi: {previewAttachment.uploadedBy || 'Y bác sĩ'}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewAttachment(null)}
                className="p-1.5 hover:bg-slate-200 rounded text-slate-500 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 flex flex-col items-center justify-center max-h-[70vh] overflow-y-auto">
              <img
                referrerPolicy="no-referrer"
                src={previewAttachment.url}
                alt={previewAttachment.name}
                className="max-h-[60vh] max-w-full object-contain rounded shadow"
              />
              {previewAttachment.description && (
                <p className="mt-2 text-xs text-slate-600 italic text-center">
                  {previewAttachment.description}
                </p>
              )}
            </div>
            <div className="p-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  handleInsertAttachmentLink(previewAttachment);
                  setPreviewAttachment(null);
                }}
                className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-lg"
              >
                Chèn vào sổ ghi chú
              </button>
              <button
                type="button"
                onClick={() => setPreviewAttachment(null)}
                className="px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs rounded-lg"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirm Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-4 sm:p-5 space-y-4 border border-slate-200">
            <div className="flex items-center gap-2.5 text-rose-600">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h4 className="text-sm font-black uppercase tracking-wide">Xác nhận xóa cuộc họp</h4>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Bạn có chắc chắn muốn xóa cuộc họp <strong>"{activeMeeting?.title}"</strong> không? Mọi sổ tay ghi chú và biên bản AI liên kết sẽ bị xóa khỏi hệ thống.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (activeMeeting) {
                    await onDeleteMeeting(activeMeeting.id);
                    setShowDeleteConfirm(false);
                  }
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg shadow-xs"
              >
                Xác nhận xóa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create New Meeting Modal */}
      {isCreating && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-2xl max-w-lg w-full p-4 sm:p-5 space-y-4 border border-slate-200 max-h-[92vh] sm:max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h4 className="text-sm font-black text-slate-900 uppercase">
                Lên Lịch Họp Giao Ban Mới
              </h4>
              <button type="button" onClick={() => setIsCreating(false)} className="p-1"><X className="w-4 h-4 text-slate-400" /></button>
            </div>

            <form onSubmit={handleCreateMeeting} className="space-y-3 text-xs">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                  Tiêu đề cuộc họp *
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="w-full p-2.5 border border-slate-200 rounded-lg font-bold text-base sm:text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Thời gian họp *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={formDateTime}
                    onChange={(e) => setFormDateTime(e.target.value)}
                    className="w-full p-2.5 border border-slate-200 rounded-lg font-mono text-sm sm:text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Địa điểm
                  </label>
                  <input
                    type="text"
                    value={formVenue}
                    onChange={(e) => setFormVenue(e.target.value)}
                    className="w-full p-2.5 border border-slate-200 rounded-lg text-base sm:text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Chủ trì
                  </label>
                  <input
                    type="text"
                    value={formChairperson}
                    onChange={(e) => setFormChairperson(e.target.value)}
                    className="w-full p-2.5 border border-slate-200 rounded-lg text-base sm:text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Thư ký
                  </label>
                  <input
                    type="text"
                    value={formSecretary}
                    onChange={(e) => setFormSecretary(e.target.value)}
                    className="w-full p-2.5 border border-slate-200 rounded-lg text-base sm:text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                  Chương trình họp (Agenda)
                </label>
                <textarea
                  value={formAgenda}
                  onChange={(e) => setFormAgenda(e.target.value)}
                  rows={3}
                  className="w-full p-2.5 border border-slate-200 rounded-lg text-sm sm:text-xs"
                  placeholder="1. Báo cáo tình hình chuyên môn..."
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreating(false)}
                  className="min-h-[40px] px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg shadow-xs"
                >
                  Khởi tạo cuộc họp
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
