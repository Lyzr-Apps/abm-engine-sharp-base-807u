'use client'

import { useState, useRef, useCallback, useEffect } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { useLyzrAgentEvents } from '@/lib/lyzrAgentEvents'
import { AgentActivityPanel } from '@/components/AgentActivityPanel'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Separator } from '@/components/ui/separator'
import { Checkbox } from '@/components/ui/checkbox'
import { Progress } from '@/components/ui/progress'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import {
  FiMail, FiUpload, FiSettings, FiActivity, FiCheck, FiX,
  FiFilter, FiDownload, FiEdit2, FiChevronRight, FiSearch,
  FiPlay, FiUsers, FiSend, FiFileText, FiLoader, FiAlertCircle,
  FiCheckCircle, FiClock, FiTarget, FiZap, FiEye
} from 'react-icons/fi'
import { FaLinkedin, FaTwitter } from 'react-icons/fa'

// ── Agent IDs ──────────────────────────────────────────────
const AGENT_IDS = {
  campaignManager: '699599e73e14d1dede75f373',
  contactAnalyzer: '699599cb0011f1752bbed0e5',
  emailSequence: '699599cb1b2656678a5fc5de',
  socialContent: '699599cb34d23932693a7fee',
  distribution: '69959a17f77e037f6b9dfabd',
  activityLogger: '69959a0445c0d653e86260d8',
}

const AGENT_INFO = [
  { id: AGENT_IDS.campaignManager, name: 'Campaign Content Manager', role: 'Manager', desc: 'Orchestrates content generation across all sub-agents' },
  { id: AGENT_IDS.contactAnalyzer, name: 'Contact & Intent Analyzer', role: 'Sub-Agent', desc: 'Analyzes contact data and buying intent signals' },
  { id: AGENT_IDS.emailSequence, name: 'Email Sequence Agent', role: 'Sub-Agent', desc: 'Generates personalized email sequences' },
  { id: AGENT_IDS.socialContent, name: 'Social Content Agent', role: 'Sub-Agent', desc: 'Creates LinkedIn and Twitter content' },
  { id: AGENT_IDS.distribution, name: 'Distribution Agent', role: 'Independent', desc: 'Sends emails via Gmail and posts via Twitter' },
  { id: AGENT_IDS.activityLogger, name: 'Activity Logger Agent', role: 'Independent', desc: 'Tracks and logs all campaign activities' },
]

// ── Types ──────────────────────────────────────────────────
interface Contact {
  name: string
  email: string
  company: string
  role: string
  industry?: string
  buying_stage: string
}

interface EmailStep {
  step: number
  subject: string
  preview_text: string
  body: string
  cta: string
  send_day: number
}

interface LinkedInPost {
  content: string
  hashtags: string[]
}

interface TwitterPost {
  content: string
}

interface CampaignContact extends Contact {
  email_sequence: EmailStep[]
  linkedin_post: LinkedInPost
  twitter_post: TwitterPost
  selected?: boolean
}

interface CampaignData {
  campaign_id: string
  total_contacts: number
  contacts: CampaignContact[]
  status: string
}

interface DistributionResult {
  contact_name: string
  channel: string
  content_type: string
  status: string
  message: string
  timestamp: string
}

interface DistributionData {
  distribution_id: string
  total_items: number
  successful: number
  failed: number
  results: DistributionResult[]
  summary: string
}

interface ActivityEntry {
  timestamp: string
  action: string
  contact_name: string
  channel: string
  content_preview: string
  status: string
}

interface ActivityData {
  log_id: string
  campaign_summary: {
    total_actions: number
    emails_sent: number
    tweets_posted: number
    linkedin_posts_created: number
    success_rate: string
  }
  entries: ActivityEntry[]
}

interface StatusMessage {
  type: 'success' | 'error' | 'info' | 'warning'
  text: string
}

type ScreenType = 'setup' | 'review' | 'log' | 'settings'

// ── JSON Response Parser ──────────────────────────────────
function parseAgentResponse(result: any): any {
  try {
    if (result?.response?.result && typeof result.response.result === 'object') {
      return result.response.result
    }
    if (result?.response?.result && typeof result.response.result === 'string') {
      try {
        return JSON.parse(result.response.result)
      } catch {
        const jsonMatch = result.response.result.match(/\{[\s\S]*\}/)
        if (jsonMatch) {
          return JSON.parse(jsonMatch[0])
        }
      }
    }
    if (result?.response?.message && typeof result.response.message === 'string') {
      try {
        return JSON.parse(result.response.message)
      } catch {
        const jsonMatch = result.response.message.match(/\{[\s\S]*\}/)
        if (jsonMatch) {
          return JSON.parse(jsonMatch[0])
        }
      }
    }
    if (result?.raw_response) {
      try {
        return JSON.parse(result.raw_response)
      } catch {
        const jsonMatch = result.raw_response.match(/\{[\s\S]*\}/)
        if (jsonMatch) {
          return JSON.parse(jsonMatch[0])
        }
      }
    }
    return null
  } catch {
    return null
  }
}

// ── Markdown Renderer ─────────────────────────────────────
function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">{part}</strong>
    ) : (
      part
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## '))
          return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# '))
          return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* '))
          return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line))
          return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm">{formatInline(line)}</p>
      })}
    </div>
  )
}

// ── CSV Parser ────────────────────────────────────────────
function parseCSV(csvText: string): Contact[] {
  const lines = csvText.trim().split('\n')
  if (lines.length < 2) return []

  const headerLine = lines[0]
  const headers = headerLine.split(',').map(h => h.trim().toLowerCase().replace(/"/g, ''))

  const nameIdx = headers.findIndex(h => h.includes('name'))
  const emailIdx = headers.findIndex(h => h.includes('email'))
  const companyIdx = headers.findIndex(h => h.includes('company'))
  const roleIdx = headers.findIndex(h => h.includes('role') || h.includes('title'))
  const industryIdx = headers.findIndex(h => h.includes('industry'))

  const contacts: Contact[] = []
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim()
    if (!line) continue
    const values = line.split(',').map(v => v.trim().replace(/"/g, ''))
    if (values.length < 2) continue

    contacts.push({
      name: nameIdx >= 0 ? values[nameIdx] ?? '' : values[0] ?? '',
      email: emailIdx >= 0 ? values[emailIdx] ?? '' : values[1] ?? '',
      company: companyIdx >= 0 ? values[companyIdx] ?? '' : values[2] ?? '',
      role: roleIdx >= 0 ? values[roleIdx] ?? '' : values[3] ?? '',
      industry: industryIdx >= 0 ? values[industryIdx] ?? '' : values[4] ?? '',
      buying_stage: 'Unknown',
    })
  }
  return contacts
}

// ── Sample Data ───────────────────────────────────────────
const SAMPLE_CONTACTS: Contact[] = [
  { name: 'Sarah Chen', email: 'sarah.chen@techcorp.com', company: 'TechCorp', role: 'VP of Engineering', industry: 'SaaS', buying_stage: 'Consideration' },
  { name: 'James Miller', email: 'james.m@innovateinc.com', company: 'Innovate Inc', role: 'CTO', industry: 'FinTech', buying_stage: 'Awareness' },
  { name: 'Maria Garcia', email: 'maria@dataflowai.com', company: 'DataFlow AI', role: 'Head of Product', industry: 'AI/ML', buying_stage: 'Decision' },
]

const SAMPLE_CAMPAIGN: CampaignData = {
  campaign_id: 'camp_abm_2025_q1',
  total_contacts: 3,
  contacts: [
    {
      name: 'Sarah Chen', email: 'sarah.chen@techcorp.com', company: 'TechCorp', role: 'VP of Engineering', industry: 'SaaS', buying_stage: 'Consideration',
      email_sequence: [
        { step: 1, subject: 'Scaling Engineering Teams with AI-Powered Workflows', preview_text: 'How TechCorp can reduce build times by 40%', body: 'Hi Sarah,\n\nI noticed TechCorp recently expanded its engineering team by 30%. Scaling teams while maintaining velocity is one of the hardest challenges in SaaS.\n\nOur platform helps companies like yours automate repetitive workflows, so your engineers can focus on building features that matter.\n\nWould you be open to a 15-minute call to explore how we could help?\n\nBest,\nAlex', cta: 'Book a 15-min call', send_day: 1 },
        { step: 2, subject: 'Quick case study: How a SaaS team shipped 2x faster', preview_text: 'Real results from a team similar to yours', body: 'Hi Sarah,\n\nI wanted to share a quick case study from a SaaS company similar to TechCorp. They reduced their deployment pipeline from 45 minutes to 12 minutes using our automation platform.\n\nThe key insight? Most bottlenecks are not in the code - they are in the process.\n\nHappy to walk you through their approach.\n\nBest,\nAlex', cta: 'See the case study', send_day: 4 },
        { step: 3, subject: 'Last thought on engineering velocity at TechCorp', preview_text: 'One idea before I go', body: 'Hi Sarah,\n\nI know your inbox is busy, so I will keep this brief. If improving engineering velocity is on your roadmap this quarter, I would love to share three specific ideas tailored to TechCorp.\n\nNo pressure - just genuine value.\n\nBest,\nAlex', cta: 'Get 3 tailored ideas', send_day: 7 },
      ],
      linkedin_post: { content: 'Engineering teams that scale successfully share one trait: they automate the boring stuff.\n\nAfter working with dozens of SaaS companies, here are 3 patterns I see in high-velocity teams:\n\n1. They treat CI/CD as a product, not an afterthought\n2. They measure developer experience, not just output\n3. They invest in tooling before they need it\n\nWhat would you add to this list?', hashtags: ['#EngineeringLeadership', '#SaaS', '#DevOps', '#Automation'] },
      twitter_post: { content: 'The best engineering teams don\'t just ship fast - they ship smart.\n\n3 patterns of high-velocity SaaS teams:\n- CI/CD as a product\n- Measure dev experience\n- Invest in tooling early\n\nWhat\'s your team\'s velocity secret?' },
      selected: true,
    },
    {
      name: 'James Miller', email: 'james.m@innovateinc.com', company: 'Innovate Inc', role: 'CTO', industry: 'FinTech', buying_stage: 'Awareness',
      email_sequence: [
        { step: 1, subject: 'The FinTech compliance automation opportunity', preview_text: 'Reduce compliance overhead by 60%', body: 'Hi James,\n\nAs CTO of Innovate Inc, you are likely balancing rapid feature development with stringent FinTech compliance requirements.\n\nWe have helped several FinTech CTOs automate compliance checks directly into their development workflow, cutting review cycles by 60%.\n\nWorth a quick conversation?\n\nBest,\nAlex', cta: 'Schedule a chat', send_day: 1 },
        { step: 2, subject: 'How FinTech teams automate SOC 2 compliance', preview_text: 'Automated compliance without slowing down', body: 'Hi James,\n\nFollowing up on my previous note. I thought you might find it interesting that three FinTech companies in our portfolio achieved SOC 2 compliance 3x faster using automated policy-as-code.\n\nThe best part? Their developers barely noticed the compliance layer was there.\n\nHappy to show you how.\n\nBest,\nAlex', cta: 'Learn more', send_day: 4 },
      ],
      linkedin_post: { content: 'FinTech CTOs face a unique challenge: move fast AND stay compliant.\n\nThe solution? Embed compliance into your CI/CD pipeline.\n\nHere is what policy-as-code looks like in practice and why the best FinTech teams are adopting it.', hashtags: ['#FinTech', '#Compliance', '#CTO', '#PolicyAsCode'] },
      twitter_post: { content: 'FinTech CTOs: you don\'t have to choose between speed and compliance.\n\nPolicy-as-code lets you embed compliance checks directly into your CI/CD pipeline.\n\nThe result? 3x faster audits, zero developer friction.' },
      selected: true,
    },
    {
      name: 'Maria Garcia', email: 'maria@dataflowai.com', company: 'DataFlow AI', role: 'Head of Product', industry: 'AI/ML', buying_stage: 'Decision',
      email_sequence: [
        { step: 1, subject: 'Accelerating DataFlow AI product iterations', preview_text: 'Ship ML features 2x faster', body: 'Hi Maria,\n\nI have been following DataFlow AI and your recent product updates are impressive. As Head of Product, you know that ML feature development cycles can be unpredictable.\n\nWe specialize in helping AI/ML product teams streamline their experiment-to-production pipeline.\n\nCould we discuss how this might benefit DataFlow AI?\n\nBest,\nAlex', cta: 'Book a demo', send_day: 1 },
      ],
      linkedin_post: { content: 'AI/ML product teams spend 80% of their time on infrastructure, not innovation.\n\nAt DataFlow AI and companies like it, the most impactful product leaders are investing in MLOps to flip that ratio.\n\nThe future of AI products is not just about better models - it is about better systems.', hashtags: ['#AI', '#MLOps', '#ProductManagement', '#MachineLearning'] },
      twitter_post: { content: 'AI product teams: are you spending 80% of time on infra instead of innovation?\n\nThe fix is MLOps investment.\n\nBetter systems > better models for shipping AI products faster.' },
      selected: true,
    },
  ],
  status: 'completed',
}

const SAMPLE_ACTIVITY: ActivityData = {
  log_id: 'log_abm_001',
  campaign_summary: {
    total_actions: 8,
    emails_sent: 4,
    tweets_posted: 2,
    linkedin_posts_created: 2,
    success_rate: '87.5%',
  },
  entries: [
    { timestamp: '2025-02-18T09:00:00Z', action: 'Email Sent', contact_name: 'Sarah Chen', channel: 'Email', content_preview: 'Scaling Engineering Teams with AI-Powered Workflows', status: 'Sent' },
    { timestamp: '2025-02-18T09:01:00Z', action: 'Tweet Posted', contact_name: 'Sarah Chen', channel: 'Twitter', content_preview: 'The best engineering teams don\'t just ship fast...', status: 'Sent' },
    { timestamp: '2025-02-18T09:02:00Z', action: 'Email Sent', contact_name: 'James Miller', channel: 'Email', content_preview: 'The FinTech compliance automation opportunity', status: 'Sent' },
    { timestamp: '2025-02-18T09:02:30Z', action: 'Tweet Posted', contact_name: 'James Miller', channel: 'Twitter', content_preview: 'FinTech CTOs: you don\'t have to choose...', status: 'Failed' },
    { timestamp: '2025-02-18T09:03:00Z', action: 'Email Sent', contact_name: 'Maria Garcia', channel: 'Email', content_preview: 'Accelerating DataFlow AI product iterations', status: 'Sent' },
    { timestamp: '2025-02-18T09:03:30Z', action: 'LinkedIn Post', contact_name: 'Maria Garcia', channel: 'LinkedIn', content_preview: 'AI/ML product teams spend 80% of their time...', status: 'Sent' },
  ],
}

// ── Status Badge Component ────────────────────────────────
function StatusBadge({ status }: { status: string }) {
  const normalized = (status ?? '').toLowerCase()
  if (normalized === 'sent' || normalized === 'success' || normalized === 'completed') {
    return <Badge className="bg-green-100 text-green-700 border-green-200 hover:bg-green-100"><FiCheckCircle className="mr-1 h-3 w-3" />{status}</Badge>
  }
  if (normalized === 'failed' || normalized === 'error') {
    return <Badge className="bg-red-100 text-red-700 border-red-200 hover:bg-red-100"><FiX className="mr-1 h-3 w-3" />{status}</Badge>
  }
  if (normalized === 'pending' || normalized === 'processing') {
    return <Badge className="bg-yellow-100 text-yellow-700 border-yellow-200 hover:bg-yellow-100"><FiClock className="mr-1 h-3 w-3" />{status}</Badge>
  }
  return <Badge variant="secondary">{status}</Badge>
}

// ── Channel Icon Component ────────────────────────────────
function ChannelIcon({ channel }: { channel: string }) {
  const normalized = (channel ?? '').toLowerCase()
  if (normalized === 'email' || normalized === 'gmail') return <FiMail className="h-4 w-4 text-primary" />
  if (normalized === 'twitter') return <FaTwitter className="h-4 w-4 text-sky-500" />
  if (normalized === 'linkedin') return <FaLinkedin className="h-4 w-4 text-blue-600" />
  return <FiSend className="h-4 w-4 text-muted-foreground" />
}

// ── Inline Status Message Component ───────────────────────
function InlineStatus({ message, onDismiss }: { message: StatusMessage | null; onDismiss: () => void }) {
  if (!message) return null
  const styles: Record<string, string> = {
    success: 'bg-green-50 border-green-200 text-green-800',
    error: 'bg-red-50 border-red-200 text-red-800',
    info: 'bg-blue-50 border-blue-200 text-blue-800',
    warning: 'bg-yellow-50 border-yellow-200 text-yellow-800',
  }
  const icons: Record<string, React.ReactNode> = {
    success: <FiCheckCircle className="h-4 w-4 flex-shrink-0" />,
    error: <FiAlertCircle className="h-4 w-4 flex-shrink-0" />,
    info: <FiAlertCircle className="h-4 w-4 flex-shrink-0" />,
    warning: <FiAlertCircle className="h-4 w-4 flex-shrink-0" />,
  }
  return (
    <div className={`flex items-start gap-3 p-4 rounded-xl border ${styles[message.type] ?? styles.info}`}>
      {icons[message.type]}
      <p className="text-sm flex-1">{message.text}</p>
      <button onClick={onDismiss} className="flex-shrink-0 hover:opacity-70 transition-opacity"><FiX className="h-4 w-4" /></button>
    </div>
  )
}

// ── Main Page ─────────────────────────────────────────────
export default function Page() {
  // Navigation
  const [activeScreen, setActiveScreen] = useState<ScreenType>('setup')

  // Sample data toggle
  const [showSample, setShowSample] = useState(false)

  // Campaign Setup state
  const [parsedContacts, setParsedContacts] = useState<Contact[]>([])
  const [intentSignals, setIntentSignals] = useState('')
  const [tone, setTone] = useState('professional')
  const [emailSteps, setEmailSteps] = useState([3])
  const [channelEmail, setChannelEmail] = useState(true)
  const [channelLinkedin, setChannelLinkedin] = useState(true)
  const [channelTwitter, setChannelTwitter] = useState(true)
  const [dragActive, setDragActive] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Campaign data
  const [campaignData, setCampaignData] = useState<CampaignData | null>(null)
  const [selectedContactIdx, setSelectedContactIdx] = useState(0)

  // Distribution data
  const [distributionData, setDistributionData] = useState<DistributionData | null>(null)

  // Activity data
  const [activityData, setActivityData] = useState<ActivityData | null>(null)
  const [activityChannelFilter, setActivityChannelFilter] = useState('all')
  const [activityStatusFilter, setActivityStatusFilter] = useState('all')

  // Settings
  const [defaultTone, setDefaultTone] = useState('professional')
  const [brandGuidelines, setBrandGuidelines] = useState('')

  // Loading & status
  const [loading, setLoading] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [statusMsg, setStatusMsg] = useState<StatusMessage | null>(null)
  const [progressValue, setProgressValue] = useState(0)

  // Session for agent activity monitoring
  const [sessionId, setSessionId] = useState<string | null>(null)
  const agentActivity = useLyzrAgentEvents(sessionId)

  // Show activity panel
  const [showAgentPanel, setShowAgentPanel] = useState(false)

  // Apply sample data effect
  useEffect(() => {
    if (showSample) {
      setParsedContacts(SAMPLE_CONTACTS)
      setIntentSignals('Contacts have shown interest in automation platforms, visited pricing pages, and downloaded case studies on engineering velocity.')
      setCampaignData(SAMPLE_CAMPAIGN)
      setActivityData(SAMPLE_ACTIVITY)
    } else {
      setParsedContacts([])
      setIntentSignals('')
      setCampaignData(null)
      setActivityData(null)
      setDistributionData(null)
    }
  }, [showSample])

  // ── File Handling ─────────────────────────────────────
  const handleFile = useCallback((file: File) => {
    if (!file.name.endsWith('.csv')) {
      setStatusMsg({ type: 'error', text: 'Please upload a CSV file.' })
      return
    }
    const reader = new FileReader()
    reader.onload = (e) => {
      const text = e.target?.result as string
      const contacts = parseCSV(text)
      if (contacts.length === 0) {
        setStatusMsg({ type: 'error', text: 'No valid contacts found in CSV. Expected columns: Name, Email, Company, Role, Industry.' })
      } else {
        setParsedContacts(contacts)
        setStatusMsg({ type: 'success', text: `Parsed ${contacts.length} contact(s) from CSV.` })
      }
    }
    reader.readAsText(file)
  }, [])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragActive(false)
    const file = e.dataTransfer.files[0]
    if (file) handleFile(file)
  }, [handleFile])

  const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) handleFile(file)
  }, [handleFile])

  // ── Generate Content ──────────────────────────────────
  const handleGenerateContent = async () => {
    if (parsedContacts.length === 0) {
      setStatusMsg({ type: 'error', text: 'Please upload contacts first.' })
      return
    }

    setLoading(true)
    setActiveAgentId(AGENT_IDS.campaignManager)
    setStatusMsg({ type: 'info', text: 'Generating ABM content... This may take a moment.' })
    setProgressValue(10)

    const channels: string[] = []
    if (channelEmail) channels.push('Email')
    if (channelLinkedin) channels.push('LinkedIn')
    if (channelTwitter) channels.push('Twitter')

    const contactsText = parsedContacts.map(c =>
      `Name: ${c.name}, Email: ${c.email}, Company: ${c.company}, Role: ${c.role}, Industry: ${c.industry ?? 'N/A'}`
    ).join('\n')

    const message = `Generate ABM campaign content for the following contacts:

${contactsText}

Intent Signals: ${intentSignals || 'General interest in our product category'}
Tone: ${tone}
Email Steps: ${emailSteps[0]}
Channels: ${channels.join(', ')}

Generate personalized email sequences, LinkedIn posts, and Twitter posts for each contact based on their role, company, industry, and buying stage.`

    const progressInterval = setInterval(() => {
      setProgressValue(prev => Math.min(prev + 5, 85))
    }, 2000)

    try {
      agentActivity.setProcessing(true)
      const result = await callAIAgent(message, AGENT_IDS.campaignManager)

      if (result?.session_id) {
        setSessionId(result.session_id)
      }

      clearInterval(progressInterval)
      setProgressValue(100)

      if (result?.success) {
        const data = parseAgentResponse(result)
        if (data && (Array.isArray(data?.contacts) || data?.campaign_id)) {
          const contacts: CampaignContact[] = Array.isArray(data.contacts)
            ? data.contacts.map((c: any) => ({
                name: c?.name ?? '',
                email: c?.email ?? '',
                company: c?.company ?? '',
                role: c?.role ?? '',
                industry: c?.industry ?? '',
                buying_stage: c?.buying_stage ?? 'Unknown',
                email_sequence: Array.isArray(c?.email_sequence) ? c.email_sequence : [],
                linkedin_post: c?.linkedin_post ?? { content: '', hashtags: [] },
                twitter_post: c?.twitter_post ?? { content: '' },
                selected: true,
              }))
            : []

          setCampaignData({
            campaign_id: data?.campaign_id ?? `camp_${Date.now()}`,
            total_contacts: data?.total_contacts ?? contacts.length,
            contacts,
            status: data?.status ?? 'completed',
          })
          setSelectedContactIdx(0)
          setStatusMsg({ type: 'success', text: `Campaign content generated for ${contacts.length} contact(s).` })
          setActiveScreen('review')
        } else {
          setStatusMsg({ type: 'warning', text: 'Agent returned a response but it could not be parsed into campaign data. Please try again.' })
        }
      } else {
        setStatusMsg({ type: 'error', text: `Content generation failed: ${result?.error ?? 'Unknown error'}` })
      }
    } catch (err: any) {
      clearInterval(progressInterval)
      setStatusMsg({ type: 'error', text: `Error: ${err?.message ?? 'Network error'}` })
    } finally {
      setLoading(false)
      setActiveAgentId(null)
      setProgressValue(0)
      agentActivity.setProcessing(false)
    }
  }

  // ── Distribute Content ────────────────────────────────
  const handleDistribute = async () => {
    if (!campaignData) return

    const selectedContacts = campaignData.contacts.filter(c => c.selected !== false)
    if (selectedContacts.length === 0) {
      setStatusMsg({ type: 'error', text: 'Please select at least one contact for distribution.' })
      return
    }

    setLoading(true)
    setActiveAgentId(AGENT_IDS.distribution)
    setStatusMsg({ type: 'info', text: 'Distributing content via Gmail and Twitter...' })

    const emailItems = selectedContacts
      .filter(() => channelEmail)
      .map(c => {
        const firstEmail = Array.isArray(c.email_sequence) && c.email_sequence.length > 0 ? c.email_sequence[0] : null
        if (!firstEmail) return ''
        return `- To: ${c.email}, Subject: ${firstEmail.subject}, Body: ${firstEmail.body}`
      })
      .filter(Boolean)

    const tweetItems = selectedContacts
      .filter(() => channelTwitter)
      .map(c => `- ${c?.twitter_post?.content ?? ''}`)
      .filter(item => item !== '- ')

    const message = `Distribute the following approved content:

${emailItems.length > 0 ? `Emails to send:\n${emailItems.join('\n')}` : ''}

${tweetItems.length > 0 ? `Twitter posts to publish:\n${tweetItems.join('\n')}` : ''}

Campaign ID: ${campaignData.campaign_id}`

    try {
      agentActivity.setProcessing(true)
      const result = await callAIAgent(message, AGENT_IDS.distribution)

      if (result?.session_id) {
        setSessionId(result.session_id)
      }

      if (result?.success) {
        const data = parseAgentResponse(result)
        if (data) {
          setDistributionData({
            distribution_id: data?.distribution_id ?? '',
            total_items: data?.total_items ?? 0,
            successful: data?.successful ?? 0,
            failed: data?.failed ?? 0,
            results: Array.isArray(data?.results) ? data.results : [],
            summary: data?.summary ?? 'Distribution completed.',
          })
          setStatusMsg({ type: 'success', text: data?.summary ?? 'Content distributed successfully.' })
        } else {
          setStatusMsg({ type: 'success', text: 'Distribution request sent. Check Activity Log for status.' })
        }
        // Auto-trigger activity logger
        handleFetchActivityLog()
      } else {
        setStatusMsg({ type: 'error', text: `Distribution failed: ${result?.error ?? 'Unknown error'}` })
      }
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: `Distribution error: ${err?.message ?? 'Network error'}` })
    } finally {
      setLoading(false)
      setActiveAgentId(null)
      agentActivity.setProcessing(false)
    }
  }

  // ── Activity Logger ───────────────────────────────────
  const handleFetchActivityLog = async () => {
    setActiveAgentId(AGENT_IDS.activityLogger)

    const message = `Log and retrieve all campaign activity for campaign ${campaignData?.campaign_id ?? 'latest'}. Include all email sends, tweet posts, and LinkedIn post activities.`

    try {
      agentActivity.setProcessing(true)
      const result = await callAIAgent(message, AGENT_IDS.activityLogger)

      if (result?.session_id) {
        setSessionId(result.session_id)
      }

      if (result?.success) {
        const data = parseAgentResponse(result)
        if (data) {
          setActivityData({
            log_id: data?.log_id ?? '',
            campaign_summary: {
              total_actions: data?.campaign_summary?.total_actions ?? 0,
              emails_sent: data?.campaign_summary?.emails_sent ?? 0,
              tweets_posted: data?.campaign_summary?.tweets_posted ?? 0,
              linkedin_posts_created: data?.campaign_summary?.linkedin_posts_created ?? 0,
              success_rate: data?.campaign_summary?.success_rate ?? '0%',
            },
            entries: Array.isArray(data?.entries) ? data.entries : [],
          })
        }
      }
    } catch {
      // Silent fallback
    } finally {
      setActiveAgentId(null)
      agentActivity.setProcessing(false)
    }
  }

  // ── Contact Editing Helpers ───────────────────────────
  const updateContactField = (contactIdx: number, field: string, value: any) => {
    if (!campaignData) return
    setCampaignData(prev => {
      if (!prev) return prev
      const contacts = [...prev.contacts]
      contacts[contactIdx] = { ...contacts[contactIdx], [field]: value }
      return { ...prev, contacts }
    })
  }

  const updateEmailStep = (contactIdx: number, stepIdx: number, field: string, value: string) => {
    if (!campaignData) return
    setCampaignData(prev => {
      if (!prev) return prev
      const contacts = [...prev.contacts]
      const emailSeq = [...(contacts[contactIdx]?.email_sequence ?? [])]
      if (emailSeq[stepIdx]) {
        emailSeq[stepIdx] = { ...emailSeq[stepIdx], [field]: value }
      }
      contacts[contactIdx] = { ...contacts[contactIdx], email_sequence: emailSeq }
      return { ...prev, contacts }
    })
  }

  const updateLinkedInPost = (contactIdx: number, field: string, value: any) => {
    if (!campaignData) return
    setCampaignData(prev => {
      if (!prev) return prev
      const contacts = [...prev.contacts]
      contacts[contactIdx] = {
        ...contacts[contactIdx],
        linkedin_post: { ...contacts[contactIdx].linkedin_post, [field]: value },
      }
      return { ...prev, contacts }
    })
  }

  const updateTwitterPost = (contactIdx: number, value: string) => {
    if (!campaignData) return
    setCampaignData(prev => {
      if (!prev) return prev
      const contacts = [...prev.contacts]
      contacts[contactIdx] = {
        ...contacts[contactIdx],
        twitter_post: { content: value },
      }
      return { ...prev, contacts }
    })
  }

  // ── Export Activity CSV ───────────────────────────────
  const exportActivityCSV = () => {
    if (!activityData || !Array.isArray(activityData.entries) || activityData.entries.length === 0) return
    const headers = 'Timestamp,Contact,Channel,Action,Content Preview,Status'
    const rows = activityData.entries.map(e =>
      `"${e?.timestamp ?? ''}","${e?.contact_name ?? ''}","${e?.channel ?? ''}","${e?.action ?? ''}","${(e?.content_preview ?? '').replace(/"/g, '""')}","${e?.status ?? ''}"`
    )
    const csv = [headers, ...rows].join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `activity_log_${activityData.log_id || 'export'}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  // ── Filtered Activity Entries ─────────────────────────
  const filteredEntries = Array.isArray(activityData?.entries)
    ? activityData.entries.filter(e => {
        const chMatch = activityChannelFilter === 'all' || (e?.channel ?? '').toLowerCase() === activityChannelFilter
        const stMatch = activityStatusFilter === 'all' || (e?.status ?? '').toLowerCase() === activityStatusFilter
        return chMatch && stMatch
      })
    : []

  // ── Current contact for review ────────────────────────
  const currentContact = campaignData?.contacts?.[selectedContactIdx] ?? null

  // ── Navigation items ──────────────────────────────────
  const navItems: { key: ScreenType; label: string; icon: React.ReactNode }[] = [
    { key: 'setup', label: 'Campaign Setup', icon: <FiTarget className="h-5 w-5" /> },
    { key: 'review', label: 'Content Review', icon: <FiEye className="h-5 w-5" /> },
    { key: 'log', label: 'Activity Log', icon: <FiActivity className="h-5 w-5" /> },
    { key: 'settings', label: 'Settings', icon: <FiSettings className="h-5 w-5" /> },
  ]

  // ── RENDER ────────────────────────────────────────────
  return (
    <div className="flex h-screen bg-gradient-to-br from-[hsl(30,50%,97%)] via-[hsl(20,45%,95%)] to-[hsl(40,40%,96%)] font-sans" style={{ letterSpacing: '-0.01em', lineHeight: '1.55' }}>
      {/* ── Sidebar ───────────────────────────────────── */}
      <aside className="w-64 flex-shrink-0 bg-card/75 backdrop-blur-2xl border-r border-border flex flex-col">
        <div className="p-6 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-primary flex items-center justify-center">
              <FiZap className="h-5 w-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="font-semibold text-base text-foreground tracking-tight">ABM Content Engine</h1>
              <p className="text-xs text-muted-foreground">Account-Based Marketing</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {navItems.map(item => (
            <button
              key={item.key}
              onClick={() => setActiveScreen(item.key)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all duration-200 ${activeScreen === item.key ? 'bg-primary text-primary-foreground shadow-md shadow-primary/20' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'}`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </nav>

        {/* Agent Status */}
        <div className="p-4 border-t border-border">
          <button
            onClick={() => setShowAgentPanel(!showAgentPanel)}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-muted-foreground hover:bg-secondary transition-colors"
          >
            <div className={`h-2 w-2 rounded-full ${loading ? 'bg-primary animate-pulse' : 'bg-green-500'}`} />
            <span>{loading ? 'Agent Working...' : 'Agents Ready'}</span>
            <FiChevronRight className={`ml-auto h-3 w-3 transition-transform ${showAgentPanel ? 'rotate-90' : ''}`} />
          </button>

          {activeAgentId && (
            <div className="mt-2 px-3">
              <p className="text-xs text-primary font-medium truncate">
                {AGENT_INFO.find(a => a.id === activeAgentId)?.name ?? 'Processing'}
              </p>
            </div>
          )}
        </div>
      </aside>

      {/* ── Main Content ──────────────────────────────── */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Top Bar */}
        <header className="h-16 flex items-center justify-between px-8 border-b border-border bg-card/50 backdrop-blur-xl flex-shrink-0">
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              {navItems.find(n => n.key === activeScreen)?.label ?? 'Dashboard'}
            </h2>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <Label htmlFor="sample-toggle" className="text-xs text-muted-foreground">Sample Data</Label>
              <Switch id="sample-toggle" checked={showSample} onCheckedChange={setShowSample} />
            </div>
          </div>
        </header>

        {/* Content Area */}
        <ScrollArea className="flex-1">
          <div className="p-8 max-w-6xl mx-auto w-full">
            {/* Status Message */}
            <div className="mb-6">
              <InlineStatus message={statusMsg} onDismiss={() => setStatusMsg(null)} />
            </div>

            {/* Loading Progress */}
            {loading && (
              <div className="mb-6 space-y-2">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <FiLoader className="h-4 w-4 animate-spin" />
                  <span>Processing with {AGENT_INFO.find(a => a.id === activeAgentId)?.name ?? 'agent'}...</span>
                </div>
                <Progress value={progressValue} className="h-2" />
              </div>
            )}

            {/* ── Screen: Campaign Setup ─────────────── */}
            {activeScreen === 'setup' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Left: Data Upload */}
                <div className="space-y-6">
                  <Card className="bg-card/75 backdrop-blur-2xl border-border shadow-md">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-base"><FiUpload className="h-5 w-5 text-primary" />Upload Contacts</CardTitle>
                      <CardDescription>Upload a CSV file with contact data (Name, Email, Company, Role, Industry)</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div
                        className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors cursor-pointer ${dragActive ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'}`}
                        onDragOver={(e) => { e.preventDefault(); setDragActive(true) }}
                        onDragLeave={() => setDragActive(false)}
                        onDrop={handleDrop}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <FiUpload className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
                        <p className="text-sm font-medium text-foreground">Drop CSV file here or click to browse</p>
                        <p className="text-xs text-muted-foreground mt-1">Supports .csv files</p>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept=".csv"
                          onChange={handleFileInput}
                          className="hidden"
                        />
                      </div>
                    </CardContent>
                  </Card>

                  {/* Parsed Contacts Preview */}
                  {parsedContacts.length > 0 && (
                    <Card className="bg-card/75 backdrop-blur-2xl border-border shadow-md">
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-base">
                          <FiUsers className="h-5 w-5 text-primary" />
                          Contacts ({parsedContacts.length})
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="overflow-x-auto">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead className="text-xs">Name</TableHead>
                                <TableHead className="text-xs">Email</TableHead>
                                <TableHead className="text-xs">Company</TableHead>
                                <TableHead className="text-xs">Role</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {parsedContacts.map((c, i) => (
                                <TableRow key={i}>
                                  <TableCell className="text-sm font-medium">{c.name}</TableCell>
                                  <TableCell className="text-sm text-muted-foreground">{c.email}</TableCell>
                                  <TableCell className="text-sm">{c.company}</TableCell>
                                  <TableCell className="text-sm">{c.role}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  {/* Intent Signals */}
                  <Card className="bg-card/75 backdrop-blur-2xl border-border shadow-md">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-base"><FiSearch className="h-5 w-5 text-primary" />Intent Signals</CardTitle>
                      <CardDescription>Describe known buying signals and intent data for these contacts</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <Textarea
                        placeholder="e.g., Visited pricing page 3 times this week, downloaded our automation whitepaper, engaged with competitor comparison posts on LinkedIn..."
                        value={intentSignals}
                        onChange={(e) => setIntentSignals(e.target.value)}
                        rows={4}
                        className="bg-background/50"
                      />
                    </CardContent>
                  </Card>
                </div>

                {/* Right: Configuration */}
                <div className="space-y-6">
                  <Card className="bg-card/75 backdrop-blur-2xl border-border shadow-md">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-base"><FiSettings className="h-5 w-5 text-primary" />Campaign Configuration</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-6">
                      {/* Tone */}
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">Tone</Label>
                        <Select value={tone} onValueChange={setTone}>
                          <SelectTrigger className="bg-background/50">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="professional">Professional</SelectItem>
                            <SelectItem value="conversational">Conversational</SelectItem>
                            <SelectItem value="bold">Bold</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      {/* Email Steps */}
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <Label className="text-sm font-medium">Email Sequence Steps</Label>
                          <span className="text-sm font-semibold text-primary">{emailSteps[0]}</span>
                        </div>
                        <Slider
                          min={1}
                          max={5}
                          step={1}
                          value={emailSteps}
                          onValueChange={setEmailSteps}
                        />
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span>1 step</span>
                          <span>5 steps</span>
                        </div>
                      </div>

                      <Separator />

                      {/* Channels */}
                      <div className="space-y-4">
                        <Label className="text-sm font-medium">Distribution Channels</Label>

                        <div className="flex items-center justify-between py-2">
                          <div className="flex items-center gap-3">
                            <FiMail className="h-5 w-5 text-primary" />
                            <div>
                              <p className="text-sm font-medium">Email (Gmail)</p>
                              <p className="text-xs text-muted-foreground">Send personalized email sequences</p>
                            </div>
                          </div>
                          <Switch checked={channelEmail} onCheckedChange={setChannelEmail} />
                        </div>

                        <div className="flex items-center justify-between py-2">
                          <div className="flex items-center gap-3">
                            <FaLinkedin className="h-5 w-5 text-blue-600" />
                            <div>
                              <p className="text-sm font-medium">LinkedIn</p>
                              <p className="text-xs text-muted-foreground">Create thought leadership posts</p>
                            </div>
                          </div>
                          <Switch checked={channelLinkedin} onCheckedChange={setChannelLinkedin} />
                        </div>

                        <div className="flex items-center justify-between py-2">
                          <div className="flex items-center gap-3">
                            <FaTwitter className="h-5 w-5 text-sky-500" />
                            <div>
                              <p className="text-sm font-medium">Twitter</p>
                              <p className="text-xs text-muted-foreground">Publish targeted tweets</p>
                            </div>
                          </div>
                          <Switch checked={channelTwitter} onCheckedChange={setChannelTwitter} />
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Generate Button */}
                  <Button
                    size="lg"
                    className="w-full h-14 text-base font-semibold shadow-lg shadow-primary/20"
                    onClick={handleGenerateContent}
                    disabled={loading || parsedContacts.length === 0}
                  >
                    {loading && activeAgentId === AGENT_IDS.campaignManager ? (
                      <><FiLoader className="mr-2 h-5 w-5 animate-spin" />Generating Content...</>
                    ) : (
                      <><FiZap className="mr-2 h-5 w-5" />Generate Campaign Content</>
                    )}
                  </Button>

                  {/* Empty state helper */}
                  {parsedContacts.length === 0 && !showSample && (
                    <Card className="bg-secondary/50 border-dashed border-border">
                      <CardContent className="py-8 text-center">
                        <FiFileText className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
                        <p className="text-sm font-medium text-foreground mb-1">No contacts uploaded yet</p>
                        <p className="text-xs text-muted-foreground">Upload a CSV file or toggle "Sample Data" to explore the app</p>
                      </CardContent>
                    </Card>
                  )}
                </div>
              </div>
            )}

            {/* ── Screen: Content Review ─────────────── */}
            {activeScreen === 'review' && (
              <div>
                {campaignData && Array.isArray(campaignData.contacts) && campaignData.contacts.length > 0 ? (
                  <div className="flex gap-6">
                    {/* Contact Sidebar */}
                    <div className="w-72 flex-shrink-0 space-y-3">
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-sm font-semibold text-foreground">Contacts ({campaignData.total_contacts})</p>
                        <Badge variant="secondary" className="text-xs">{campaignData.campaign_id}</Badge>
                      </div>

                      {campaignData.contacts.map((contact, idx) => (
                        <Card
                          key={idx}
                          className={`cursor-pointer transition-all duration-200 ${selectedContactIdx === idx ? 'border-primary bg-primary/5 shadow-md shadow-primary/10' : 'bg-card/75 hover:bg-card border-border'}`}
                          onClick={() => setSelectedContactIdx(idx)}
                        >
                          <CardContent className="p-4">
                            <div className="flex items-start gap-3">
                              <Checkbox
                                checked={contact.selected !== false}
                                onCheckedChange={(checked) => updateContactField(idx, 'selected', checked)}
                                onClick={(e) => e.stopPropagation()}
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-semibold truncate">{contact.name}</p>
                                <p className="text-xs text-muted-foreground truncate">{contact.company}</p>
                                <div className="flex items-center gap-2 mt-2 flex-wrap">
                                  <Badge variant="secondary" className="text-xs">{contact.role}</Badge>
                                  <Badge className="text-xs bg-primary/10 text-primary border-primary/20 hover:bg-primary/10">{contact.buying_stage}</Badge>
                                </div>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      ))}

                      {/* Distribute Button */}
                      <Separator className="my-4" />
                      <Button
                        className="w-full shadow-md shadow-primary/20"
                        onClick={handleDistribute}
                        disabled={loading}
                      >
                        {loading && activeAgentId === AGENT_IDS.distribution ? (
                          <><FiLoader className="mr-2 h-4 w-4 animate-spin" />Distributing...</>
                        ) : (
                          <><FiSend className="mr-2 h-4 w-4" />Approve & Distribute</>
                        )}
                      </Button>
                    </div>

                    {/* Content Area */}
                    <div className="flex-1 min-w-0">
                      {currentContact ? (
                        <Card className="bg-card/75 backdrop-blur-2xl border-border shadow-md">
                          <CardHeader>
                            <div className="flex items-center justify-between">
                              <div>
                                <CardTitle className="text-base">{currentContact.name}</CardTitle>
                                <CardDescription>{currentContact.email} -- {currentContact.company} -- {currentContact.role}</CardDescription>
                              </div>
                              <Badge className="bg-primary/10 text-primary border-primary/20 hover:bg-primary/10">{currentContact.buying_stage}</Badge>
                            </div>
                          </CardHeader>
                          <CardContent>
                            <Tabs defaultValue="email" className="w-full">
                              <TabsList className="grid w-full grid-cols-3 mb-6">
                                <TabsTrigger value="email" className="flex items-center gap-2"><FiMail className="h-4 w-4" />Email Sequence</TabsTrigger>
                                <TabsTrigger value="linkedin" className="flex items-center gap-2"><FaLinkedin className="h-4 w-4" />LinkedIn</TabsTrigger>
                                <TabsTrigger value="twitter" className="flex items-center gap-2"><FaTwitter className="h-4 w-4" />Twitter</TabsTrigger>
                              </TabsList>

                              {/* Email Tab */}
                              <TabsContent value="email">
                                {Array.isArray(currentContact.email_sequence) && currentContact.email_sequence.length > 0 ? (
                                  <Accordion type="single" collapsible className="space-y-3">
                                    {currentContact.email_sequence.map((step, sIdx) => (
                                      <AccordionItem key={sIdx} value={`step-${sIdx}`} className="border border-border rounded-xl px-4 bg-background/50">
                                        <AccordionTrigger className="py-4 hover:no-underline">
                                          <div className="flex items-center gap-3 text-left">
                                            <Badge variant="secondary" className="h-7 w-7 rounded-full flex items-center justify-center text-xs p-0">{step.step ?? sIdx + 1}</Badge>
                                            <div>
                                              <p className="text-sm font-medium">{step.subject}</p>
                                              <p className="text-xs text-muted-foreground">Day {step.send_day} -- {step.preview_text}</p>
                                            </div>
                                          </div>
                                        </AccordionTrigger>
                                        <AccordionContent className="pb-4 space-y-4">
                                          <div className="space-y-2">
                                            <Label className="text-xs font-medium">Subject</Label>
                                            <Input
                                              value={step.subject}
                                              onChange={(e) => updateEmailStep(selectedContactIdx, sIdx, 'subject', e.target.value)}
                                              className="bg-background/50"
                                            />
                                          </div>
                                          <div className="space-y-2">
                                            <Label className="text-xs font-medium">Preview Text</Label>
                                            <Input
                                              value={step.preview_text}
                                              onChange={(e) => updateEmailStep(selectedContactIdx, sIdx, 'preview_text', e.target.value)}
                                              className="bg-background/50"
                                            />
                                          </div>
                                          <div className="space-y-2">
                                            <Label className="text-xs font-medium">Body</Label>
                                            <Textarea
                                              value={step.body}
                                              onChange={(e) => updateEmailStep(selectedContactIdx, sIdx, 'body', e.target.value)}
                                              rows={8}
                                              className="bg-background/50 text-sm"
                                            />
                                          </div>
                                          <div className="grid grid-cols-2 gap-4">
                                            <div className="space-y-2">
                                              <Label className="text-xs font-medium">CTA</Label>
                                              <Input
                                                value={step.cta}
                                                onChange={(e) => updateEmailStep(selectedContactIdx, sIdx, 'cta', e.target.value)}
                                                className="bg-background/50"
                                              />
                                            </div>
                                            <div className="space-y-2">
                                              <Label className="text-xs font-medium">Send Day</Label>
                                              <Input
                                                type="number"
                                                value={step.send_day}
                                                onChange={(e) => updateEmailStep(selectedContactIdx, sIdx, 'send_day', e.target.value)}
                                                className="bg-background/50"
                                              />
                                            </div>
                                          </div>
                                        </AccordionContent>
                                      </AccordionItem>
                                    ))}
                                  </Accordion>
                                ) : (
                                  <div className="py-12 text-center">
                                    <FiMail className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
                                    <p className="text-sm text-muted-foreground">No email sequence generated for this contact.</p>
                                  </div>
                                )}
                              </TabsContent>

                              {/* LinkedIn Tab */}
                              <TabsContent value="linkedin">
                                <div className="space-y-4">
                                  <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                      <Label className="text-sm font-medium">LinkedIn Post Content</Label>
                                      <FiEdit2 className="h-4 w-4 text-muted-foreground" />
                                    </div>
                                    <Textarea
                                      value={currentContact.linkedin_post?.content ?? ''}
                                      onChange={(e) => updateLinkedInPost(selectedContactIdx, 'content', e.target.value)}
                                      rows={8}
                                      className="bg-background/50 text-sm"
                                    />
                                  </div>
                                  <div className="space-y-2">
                                    <Label className="text-sm font-medium">Hashtags</Label>
                                    <Input
                                      value={Array.isArray(currentContact.linkedin_post?.hashtags) ? currentContact.linkedin_post.hashtags.join(' ') : ''}
                                      onChange={(e) => updateLinkedInPost(selectedContactIdx, 'hashtags', e.target.value.split(' ').filter(Boolean))}
                                      placeholder="#ABM #Marketing"
                                      className="bg-background/50"
                                    />
                                    <div className="flex gap-2 flex-wrap mt-2">
                                      {Array.isArray(currentContact.linkedin_post?.hashtags) && currentContact.linkedin_post.hashtags.map((tag, i) => (
                                        <Badge key={i} variant="secondary" className="text-xs">{tag}</Badge>
                                      ))}
                                    </div>
                                  </div>

                                  {/* Preview */}
                                  <Card className="bg-background/50 border-border">
                                    <CardHeader className="pb-2">
                                      <p className="text-xs font-medium text-muted-foreground">Preview</p>
                                    </CardHeader>
                                    <CardContent>
                                      <div className="text-sm whitespace-pre-wrap">{currentContact.linkedin_post?.content ?? ''}</div>
                                      <div className="flex gap-2 flex-wrap mt-3">
                                        {Array.isArray(currentContact.linkedin_post?.hashtags) && currentContact.linkedin_post.hashtags.map((tag, i) => (
                                          <span key={i} className="text-xs text-primary font-medium">{tag}</span>
                                        ))}
                                      </div>
                                    </CardContent>
                                  </Card>
                                </div>
                              </TabsContent>

                              {/* Twitter Tab */}
                              <TabsContent value="twitter">
                                <div className="space-y-4">
                                  <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                      <Label className="text-sm font-medium">Tweet Content</Label>
                                      <span className={`text-xs font-mono ${(currentContact.twitter_post?.content?.length ?? 0) > 280 ? 'text-destructive' : 'text-muted-foreground'}`}>
                                        {currentContact.twitter_post?.content?.length ?? 0}/280
                                      </span>
                                    </div>
                                    <Textarea
                                      value={currentContact.twitter_post?.content ?? ''}
                                      onChange={(e) => updateTwitterPost(selectedContactIdx, e.target.value)}
                                      rows={4}
                                      maxLength={280}
                                      className="bg-background/50 text-sm"
                                    />
                                  </div>

                                  {/* Preview */}
                                  <Card className="bg-background/50 border-border">
                                    <CardHeader className="pb-2">
                                      <p className="text-xs font-medium text-muted-foreground">Preview</p>
                                    </CardHeader>
                                    <CardContent>
                                      <div className="flex items-start gap-3">
                                        <div className="h-10 w-10 rounded-full bg-sky-100 flex items-center justify-center flex-shrink-0">
                                          <FaTwitter className="h-5 w-5 text-sky-500" />
                                        </div>
                                        <div>
                                          <p className="text-sm font-semibold">Your Brand</p>
                                          <p className="text-sm whitespace-pre-wrap mt-1">{currentContact.twitter_post?.content ?? ''}</p>
                                        </div>
                                      </div>
                                    </CardContent>
                                  </Card>
                                </div>
                              </TabsContent>
                            </Tabs>
                          </CardContent>
                        </Card>
                      ) : (
                        <Card className="bg-secondary/50 border-dashed border-border">
                          <CardContent className="py-16 text-center">
                            <FiEye className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
                            <p className="text-sm font-medium text-foreground mb-1">Select a contact to review content</p>
                          </CardContent>
                        </Card>
                      )}

                      {/* Distribution Results */}
                      {distributionData && (
                        <Card className="mt-6 bg-card/75 backdrop-blur-2xl border-border shadow-md">
                          <CardHeader>
                            <CardTitle className="text-base flex items-center gap-2"><FiSend className="h-5 w-5 text-primary" />Distribution Results</CardTitle>
                            <CardDescription>{distributionData.summary}</CardDescription>
                          </CardHeader>
                          <CardContent>
                            <div className="grid grid-cols-3 gap-4 mb-4">
                              <div className="text-center p-3 rounded-xl bg-background/50">
                                <p className="text-2xl font-bold text-foreground">{distributionData.total_items}</p>
                                <p className="text-xs text-muted-foreground">Total Items</p>
                              </div>
                              <div className="text-center p-3 rounded-xl bg-green-50">
                                <p className="text-2xl font-bold text-green-700">{distributionData.successful}</p>
                                <p className="text-xs text-green-600">Successful</p>
                              </div>
                              <div className="text-center p-3 rounded-xl bg-red-50">
                                <p className="text-2xl font-bold text-red-700">{distributionData.failed}</p>
                                <p className="text-xs text-red-600">Failed</p>
                              </div>
                            </div>
                            {Array.isArray(distributionData.results) && distributionData.results.length > 0 && (
                              <Table>
                                <TableHeader>
                                  <TableRow>
                                    <TableHead className="text-xs">Contact</TableHead>
                                    <TableHead className="text-xs">Channel</TableHead>
                                    <TableHead className="text-xs">Type</TableHead>
                                    <TableHead className="text-xs">Status</TableHead>
                                    <TableHead className="text-xs">Message</TableHead>
                                  </TableRow>
                                </TableHeader>
                                <TableBody>
                                  {distributionData.results.map((r, i) => (
                                    <TableRow key={i}>
                                      <TableCell className="text-sm">{r?.contact_name ?? ''}</TableCell>
                                      <TableCell><div className="flex items-center gap-2"><ChannelIcon channel={r?.channel ?? ''} /><span className="text-sm">{r?.channel ?? ''}</span></div></TableCell>
                                      <TableCell className="text-sm">{r?.content_type ?? ''}</TableCell>
                                      <TableCell><StatusBadge status={r?.status ?? ''} /></TableCell>
                                      <TableCell className="text-xs text-muted-foreground max-w-48 truncate">{r?.message ?? ''}</TableCell>
                                    </TableRow>
                                  ))}
                                </TableBody>
                              </Table>
                            )}
                          </CardContent>
                        </Card>
                      )}
                    </div>
                  </div>
                ) : (
                  <Card className="bg-secondary/50 border-dashed border-border">
                    <CardContent className="py-16 text-center">
                      <FiEye className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                      <p className="text-base font-medium text-foreground mb-2">No campaign content generated yet</p>
                      <p className="text-sm text-muted-foreground mb-6">Go to Campaign Setup to upload contacts and generate content</p>
                      <Button variant="outline" onClick={() => setActiveScreen('setup')}>
                        <FiTarget className="mr-2 h-4 w-4" />Go to Campaign Setup
                      </Button>
                    </CardContent>
                  </Card>
                )}
              </div>
            )}

            {/* ── Screen: Activity Log ───────────────── */}
            {activeScreen === 'log' && (
              <div className="space-y-6">
                {/* Summary Cards */}
                {activityData?.campaign_summary && (
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                    <Card className="bg-card/75 backdrop-blur-2xl border-border shadow-sm">
                      <CardContent className="p-4 text-center">
                        <p className="text-2xl font-bold text-foreground">{activityData.campaign_summary.total_actions}</p>
                        <p className="text-xs text-muted-foreground mt-1">Total Actions</p>
                      </CardContent>
                    </Card>
                    <Card className="bg-card/75 backdrop-blur-2xl border-border shadow-sm">
                      <CardContent className="p-4 text-center">
                        <p className="text-2xl font-bold text-primary">{activityData.campaign_summary.emails_sent}</p>
                        <p className="text-xs text-muted-foreground mt-1">Emails Sent</p>
                      </CardContent>
                    </Card>
                    <Card className="bg-card/75 backdrop-blur-2xl border-border shadow-sm">
                      <CardContent className="p-4 text-center">
                        <p className="text-2xl font-bold text-sky-500">{activityData.campaign_summary.tweets_posted}</p>
                        <p className="text-xs text-muted-foreground mt-1">Tweets Posted</p>
                      </CardContent>
                    </Card>
                    <Card className="bg-card/75 backdrop-blur-2xl border-border shadow-sm">
                      <CardContent className="p-4 text-center">
                        <p className="text-2xl font-bold text-blue-600">{activityData.campaign_summary.linkedin_posts_created}</p>
                        <p className="text-xs text-muted-foreground mt-1">LinkedIn Posts</p>
                      </CardContent>
                    </Card>
                    <Card className="bg-card/75 backdrop-blur-2xl border-border shadow-sm">
                      <CardContent className="p-4 text-center">
                        <p className="text-2xl font-bold text-green-600">{activityData.campaign_summary.success_rate}</p>
                        <p className="text-xs text-muted-foreground mt-1">Success Rate</p>
                      </CardContent>
                    </Card>
                  </div>
                )}

                {/* Filters & Actions */}
                <Card className="bg-card/75 backdrop-blur-2xl border-border shadow-md">
                  <CardHeader>
                    <div className="flex items-center justify-between flex-wrap gap-4">
                      <CardTitle className="flex items-center gap-2 text-base"><FiActivity className="h-5 w-5 text-primary" />Activity Log</CardTitle>
                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-2">
                          <FiFilter className="h-4 w-4 text-muted-foreground" />
                          <Select value={activityChannelFilter} onValueChange={setActivityChannelFilter}>
                            <SelectTrigger className="w-32 h-9 text-xs bg-background/50">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="all">All Channels</SelectItem>
                              <SelectItem value="email">Email</SelectItem>
                              <SelectItem value="twitter">Twitter</SelectItem>
                              <SelectItem value="linkedin">LinkedIn</SelectItem>
                            </SelectContent>
                          </Select>
                          <Select value={activityStatusFilter} onValueChange={setActivityStatusFilter}>
                            <SelectTrigger className="w-28 h-9 text-xs bg-background/50">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="all">All Status</SelectItem>
                              <SelectItem value="sent">Sent</SelectItem>
                              <SelectItem value="failed">Failed</SelectItem>
                              <SelectItem value="pending">Pending</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handleFetchActivityLog}
                          disabled={loading}
                        >
                          {loading && activeAgentId === AGENT_IDS.activityLogger ? (
                            <FiLoader className="mr-2 h-4 w-4 animate-spin" />
                          ) : (
                            <FiActivity className="mr-2 h-4 w-4" />
                          )}
                          Refresh
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={exportActivityCSV}
                          disabled={!activityData || !Array.isArray(activityData.entries) || activityData.entries.length === 0}
                        >
                          <FiDownload className="mr-2 h-4 w-4" />Export CSV
                        </Button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {filteredEntries.length > 0 ? (
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead className="text-xs">Timestamp</TableHead>
                              <TableHead className="text-xs">Contact</TableHead>
                              <TableHead className="text-xs">Channel</TableHead>
                              <TableHead className="text-xs">Action</TableHead>
                              <TableHead className="text-xs">Content Preview</TableHead>
                              <TableHead className="text-xs">Status</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {filteredEntries.map((entry, i) => (
                              <TableRow key={i}>
                                <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                                  {entry?.timestamp ? new Date(entry.timestamp).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '--'}
                                </TableCell>
                                <TableCell className="text-sm font-medium">{entry?.contact_name ?? '--'}</TableCell>
                                <TableCell>
                                  <div className="flex items-center gap-2">
                                    <ChannelIcon channel={entry?.channel ?? ''} />
                                    <span className="text-sm">{entry?.channel ?? ''}</span>
                                  </div>
                                </TableCell>
                                <TableCell className="text-sm">{entry?.action ?? ''}</TableCell>
                                <TableCell className="text-xs text-muted-foreground max-w-64 truncate">{entry?.content_preview ?? ''}</TableCell>
                                <TableCell><StatusBadge status={entry?.status ?? ''} /></TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    ) : (
                      <div className="py-16 text-center">
                        <FiActivity className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
                        <p className="text-sm font-medium text-foreground mb-1">No campaign activity yet</p>
                        <p className="text-xs text-muted-foreground">Activity will appear here after you distribute campaign content</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            )}

            {/* ── Screen: Settings ───────────────────── */}
            {activeScreen === 'settings' && (
              <div className="max-w-2xl space-y-6">
                {/* Default Preferences */}
                <Card className="bg-card/75 backdrop-blur-2xl border-border shadow-md">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base"><FiSettings className="h-5 w-5 text-primary" />Default Preferences</CardTitle>
                    <CardDescription>Configure default settings for new campaigns</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Default Tone</Label>
                      <Select value={defaultTone} onValueChange={setDefaultTone}>
                        <SelectTrigger className="bg-background/50">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="professional">Professional</SelectItem>
                          <SelectItem value="conversational">Conversational</SelectItem>
                          <SelectItem value="bold">Bold</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <Separator />

                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Brand Voice Guidelines</Label>
                      <Textarea
                        value={brandGuidelines}
                        onChange={(e) => setBrandGuidelines(e.target.value)}
                        placeholder="Describe your brand's voice, tone, and messaging guidelines..."
                        rows={5}
                        className="bg-background/50"
                      />
                      <p className="text-xs text-muted-foreground">These guidelines will be included in content generation prompts</p>
                    </div>
                  </CardContent>
                </Card>

                {/* Integration Status */}
                <Card className="bg-card/75 backdrop-blur-2xl border-border shadow-md">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base"><FiZap className="h-5 w-5 text-primary" />Integrations</CardTitle>
                    <CardDescription>Connected services for content distribution</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between p-4 rounded-xl bg-background/50 border border-border">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-xl bg-red-50 flex items-center justify-center">
                          <FiMail className="h-5 w-5 text-red-500" />
                        </div>
                        <div>
                          <p className="text-sm font-medium">Gmail</p>
                          <p className="text-xs text-muted-foreground">Send personalized emails</p>
                        </div>
                      </div>
                      <Badge className="bg-green-100 text-green-700 border-green-200 hover:bg-green-100"><FiCheck className="mr-1 h-3 w-3" />Connected</Badge>
                    </div>

                    <div className="flex items-center justify-between p-4 rounded-xl bg-background/50 border border-border">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-xl bg-sky-50 flex items-center justify-center">
                          <FaTwitter className="h-5 w-5 text-sky-500" />
                        </div>
                        <div>
                          <p className="text-sm font-medium">Twitter</p>
                          <p className="text-xs text-muted-foreground">Post targeted tweets</p>
                        </div>
                      </div>
                      <Badge className="bg-green-100 text-green-700 border-green-200 hover:bg-green-100"><FiCheck className="mr-1 h-3 w-3" />Connected</Badge>
                    </div>

                    <div className="flex items-center justify-between p-4 rounded-xl bg-background/50 border border-border">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-xl bg-blue-50 flex items-center justify-center">
                          <FaLinkedin className="h-5 w-5 text-blue-600" />
                        </div>
                        <div>
                          <p className="text-sm font-medium">LinkedIn</p>
                          <p className="text-xs text-muted-foreground">Create thought leadership posts</p>
                        </div>
                      </div>
                      <Badge variant="secondary" className="text-xs"><FiClock className="mr-1 h-3 w-3" />Content Only</Badge>
                    </div>
                  </CardContent>
                </Card>

                {/* Agent Information */}
                <Card className="bg-card/75 backdrop-blur-2xl border-border shadow-md">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base"><FiUsers className="h-5 w-5 text-primary" />Agent Network</CardTitle>
                    <CardDescription>AI agents powering the ABM Content Engine</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {AGENT_INFO.map((agent) => (
                      <div key={agent.id} className="flex items-center gap-3 p-3 rounded-xl bg-background/50 border border-border">
                        <div className={`h-2 w-2 rounded-full flex-shrink-0 ${activeAgentId === agent.id ? 'bg-primary animate-pulse' : 'bg-green-500'}`} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-medium truncate">{agent.name}</p>
                            <Badge variant="secondary" className="text-xs flex-shrink-0">{agent.role}</Badge>
                          </div>
                          <p className="text-xs text-muted-foreground truncate">{agent.desc}</p>
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        </ScrollArea>
      </main>

      {/* ── Agent Activity Panel ─────────────────────── */}
      {showAgentPanel && (
        <div className="w-80 flex-shrink-0 border-l border-border bg-card/75 backdrop-blur-2xl overflow-hidden">
          <div className="p-4 border-b border-border flex items-center justify-between">
            <p className="text-sm font-semibold text-foreground">Agent Activity</p>
            <button onClick={() => setShowAgentPanel(false)} className="text-muted-foreground hover:text-foreground transition-colors">
              <FiX className="h-4 w-4" />
            </button>
          </div>
          <ScrollArea className="h-[calc(100vh-65px)]">
            <div className="p-2">
              <AgentActivityPanel
                isConnected={agentActivity.isConnected}
                events={agentActivity.events}
                thinkingEvents={agentActivity.thinkingEvents}
                lastThinkingMessage={agentActivity.lastThinkingMessage}
                activeAgentId={agentActivity.activeAgentId}
                activeAgentName={agentActivity.activeAgentName}
                isProcessing={agentActivity.isProcessing}
              />
            </div>
          </ScrollArea>
        </div>
      )}
    </div>
  )
}
