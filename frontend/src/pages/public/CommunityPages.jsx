import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Send, Mail, AlertTriangle, MessageSquare } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { usePageTitle, PageBanner, ErrorBanner } from '../../components/common/UI.jsx';

const contactSchema = z.object({
  contactName: z.string().trim().min(2, 'Please enter your name'),
  contactEmail: z.string().trim().email('Please enter a valid email'),
  subject: z.string().trim().min(3, 'Subject is required'),
  message: z.string().trim().min(10, 'Message must be at least 10 characters'),
});

// PAGE 16 — Contact Us (/contact)
export function ContactPage() {
  usePageTitle('Contact Us');
  const { addToast } = useToast();
  const [submitted, setSubmitted] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(contactSchema) });

  const onSubmit = async (values) => {
    setErrMsg('');
    try {
      await api.post('/public/feedback', {
        type: 'contact',
        category: 'general_contact',
        ...values,
      });
      setSubmitted(true);
      reset();
      addToast('Message submitted successfully', 'success');
    } catch (err) {
      setErrMsg(getApiErrorMessage(err));
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageBanner
        eyebrow="BREATHEWISE AI / CONTACT"
        badgeText="We are here to help"
        title="Contact Us"
        subtitle="Send questions, data transparency inquiries, or support messages to our team."
        icon={Mail}
      />

      <ErrorBanner message={errMsg} />

      {submitted && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          Thank you for reaching out. Your inquiry has been recorded for staff review.
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="bw-card p-6 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="contact-name" className="bw-label">Your Name</label>
            <input id="contact-name" {...register('contactName')} className="bw-input" placeholder="Full name" />
            {errors.contactName && (
              <p className="text-xs text-rose-600 mt-1">{errors.contactName.message}</p>
            )}
          </div>
          <div>
            <label htmlFor="contact-email" className="bw-label">Email Address</label>
            <input id="contact-email" {...register('contactEmail')} className="bw-input" placeholder="you@example.com" />
            {errors.contactEmail && (
              <p className="text-xs text-rose-600 mt-1">{errors.contactEmail.message}</p>
            )}
          </div>
        </div>
        <div>
          <label htmlFor="contact-subject" className="bw-label">Subject</label>
          <input id="contact-subject" {...register('subject')} className="bw-input" placeholder="How can we help?" />
          {errors.subject && <p className="text-xs text-rose-600 mt-1">{errors.subject.message}</p>}
        </div>
        <div>
          <label htmlFor="contact-message" className="bw-label">Message</label>
          <textarea
            id="contact-message"
            {...register('message')}
            rows={5}
            className="bw-input"
            placeholder="Write your message..."
          />
          {errors.message && <p className="text-xs text-rose-600 mt-1">{errors.message.message}</p>}
        </div>
        <button type="submit" disabled={isSubmitting} className="bw-btn-primary">
          <Send className="h-4 w-4" />
          {isSubmitting ? 'Sending...' : 'Send Message'}
        </button>
      </form>
    </div>
  );
}

// PAGE 17 — Report a Problem (/report-issue)
export function ReportIssuePage() {
  usePageTitle('Report a Problem');
  const { addToast } = useToast();
  const [category, setCategory] = useState('incorrect_station_metadata');
  const [stationId, setStationId] = useState('');
  const [pageReference, setPageReference] = useState('');
  const [message, setMessage] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return setAttachmentName('');
    if (!/\.(png|jpe?g|webp)$/i.test(file.name) || file.size > 5 * 1024 * 1024) {
      setError('Only PNG, JPG, or WEBP files under 5 MB are permitted.');
      return;
    }
    setError('');
    setAttachmentName(file.name);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (message.trim().length < 10) {
      setError('Please describe the issue in at least 10 characters.');
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/public/feedback', {
        type: 'station_issue',
        category,
        stationId,
        pageReference,
        message,
        attachmentName,
      });
      setMessage('');
      setStationId('');
      setAttachmentName('');
      addToast('Issue report submitted to operations staff', 'success');
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageBanner
        eyebrow="BREATHEWISE AI / DATA QUALITY"
        badgeText="Help us improve station accuracy"
        title="Report a Problem"
        subtitle="Report station metadata errors, stale timestamps, accessibility or technical issues."
        icon={AlertTriangle}
      />
      <ErrorBanner message={error} />
      <form onSubmit={handleSubmit} className="bw-card p-6 space-y-4">
        <div>
          <label htmlFor="issue-category" className="bw-label">Issue Category</label>
          <select id="issue-category" value={category} onChange={(e) => setCategory(e.target.value)} className="bw-input">
            <option value="incorrect_station_metadata">Incorrect monitoring station metadata</option>
            <option value="data_freshness_problem">Data freshness / timestamp problem</option>
            <option value="broken_feature">Broken feature</option>
            <option value="incorrect_content">Incorrect informational content</option>
            <option value="accessibility_problem">Accessibility problem</option>
            <option value="other_technical">Other technical issue</option>
          </select>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="issue-station-id" className="bw-label">Station ID / Name (Optional)</label>
            <input
              id="issue-station-id"
              type="text"
              value={stationId}
              onChange={(e) => setStationId(e.target.value)}
              className="bw-input"
              placeholder="e.g., cpcb:delhi-anand-vihar"
            />
          </div>
          <div>
            <label htmlFor="issue-page-ref" className="bw-label">Page URL / Section (Optional)</label>
            <input
              id="issue-page-ref"
              type="text"
              value={pageReference}
              onChange={(e) => setPageReference(e.target.value)}
              className="bw-input"
              placeholder="/air-quality or /map"
            />
          </div>
        </div>
        <div>
          <label htmlFor="issue-description" className="bw-label">Description</label>
          <textarea
            id="issue-description"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={4}
            className="bw-input"
            placeholder="Describe what you observed and expected..."
            required
          />
        </div>
        <div>
          <label htmlFor="issue-attachment" className="bw-label">Optional Screenshot Reference (PNG/JPG/WEBP, max 5 MB)</label>
          <input id="issue-attachment" type="file" accept=".png,.jpg,.jpeg,.webp" onChange={handleFileChange} className="text-xs" />
          {attachmentName && (
            <p className="text-xs text-teal-700 mt-1">Validated attachment: {attachmentName}</p>
          )}
        </div>
        <button type="submit" disabled={submitting} className="bw-btn-primary">
          {submitting ? 'Submitting...' : 'Submit Issue Report'}
        </button>
      </form>
    </div>
  );
}

// PAGE 18 — Community Feedback (/feedback)
export function FeedbackPage() {
  usePageTitle('Community Feedback');
  const { addToast } = useToast();
  const [category, setCategory] = useState('usability');
  const [pageReference, setPageReference] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await api.post('/public/feedback', {
        type: 'feedback',
        category,
        pageReference,
        contactEmail,
        message,
      });
      setMessage('');
      addToast('Thank you for your feedback!', 'success');
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageBanner
        eyebrow="BREATHEWISE AI / COMMUNITY"
        badgeText="Share your feedback"
        title="Community Feedback"
        subtitle="Share suggestions to improve air quality clarity, AI explanations, or accessibility."
        icon={MessageSquare}
      />
      <ErrorBanner message={error} />
      <form onSubmit={handleSubmit} className="bw-card p-6 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="feedback-category" className="bw-label">Feedback Category</label>
            <select id="feedback-category" value={category} onChange={(e) => setCategory(e.target.value)} className="bw-input">
              <option value="usability">Usability & Design</option>
              <option value="ai_explanations">AI Copilot Explanations</option>
              <option value="data_coverage">City & Station Coverage</option>
              <option value="feature_request">Feature Request</option>
            </select>
          </div>
          <div>
            <label htmlFor="feedback-page-ref" className="bw-label">Page Reference (Optional)</label>
            <input
              id="feedback-page-ref"
              type="text"
              value={pageReference}
              onChange={(e) => setPageReference(e.target.value)}
              className="bw-input"
              placeholder="/dashboard/assistant"
            />
          </div>
        </div>
        <div>
          <label htmlFor="feedback-email" className="bw-label">Optional Contact Email (for follow-up)</label>
          <input
            id="feedback-email"
            type="email"
            value={contactEmail}
            onChange={(e) => setContactEmail(e.target.value)}
            className="bw-input"
            placeholder="you@example.com"
          />
        </div>
        <div>
          <label htmlFor="feedback-message" className="bw-label">Your Feedback</label>
          <textarea
            id="feedback-message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={4}
            className="bw-input"
            required
            placeholder="Tell us what worked well or what we should improve..."
          />
        </div>
        <button type="submit" disabled={submitting} className="bw-btn-primary">
          {submitting ? 'Submitting...' : 'Submit Feedback'}
        </button>
      </form>
    </div>
  );
}
