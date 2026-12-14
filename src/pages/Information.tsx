import { Link } from 'react-router-dom';
import { LegalPage } from '@/components/LegalPage';

const updated = 'December 13, 2026';

export function About() {
  return <LegalPage title="About The Night Club" sections={[
    { heading: 'Our vision', body: ['A developer should be able to show how they solved a problem with others, wherever they studied or worked. We want a shared coding session to become a starting point for lasting professional connections.'] },
    { heading: 'Our mission', body: ['We help students, independent developers and teams practice together, explain decisions as they code and share finished projects through a portfolio.'] },
    { heading: 'Our agenda', body: ['First, make edits survive file switches and interrupted connections. Next, make room invitations, permissions and publishing choices easy to understand. Expand language support and repository integration only when each workflow has been tested.'] },
    { heading: 'Our principles', body: [
      'Security and privacy guide who can access a project and what contributors choose to share. Reliability means reporting a failed save while there is still time to act.',
      'Transparency and accountability mean separating planned features from working ones and explaining what changed when we fix a problem.',
      'Accessibility and continuous improvement mean testing with keyboards, small screens and reduced motion, then using your feedback to decide what to fix next.',
    ] },
  ]}>
    <blockquote className="mt-8 border-l-2 border-primary pl-5 text-2xl font-medium">Code together. Learn out loud.</blockquote>
    <Link className="mt-7 inline-block underline underline-offset-4" to="/projects">Explore community projects</Link>
  </LegalPage>;
}

export function Security() {
  return <LegalPage title="Security Policy" updated={updated} sections={[
    { heading: 'Account and project protection', body: [
      'The app uses Supabase sessions. Database policies govern access to stored records. Personal project files are designed for their owner. Collaboration rooms have separate membership and sharing rules.',
      'Use a unique password, sign out on shared devices and send invitations only to intended participants. Treat a shared snippet link as public. Keep secrets out of code and chat.',
    ] },
    { heading: 'Running and saving code', body: [
      'JavaScript and TypeScript snippets run in a browser worker inside a sandboxed frame with a time limit. Only run code you trust. Keep a separate backup of important work, especially when the editor shows a connection or save error.',
    ] },
    { heading: 'Report a concern privately', body: [
      'Email the address below with the subject “Security report”. Include the affected page, approximate time, impact and steps observed using your own account. Remove tokens, invitation codes, passwords and other people’s information.',
      'Stop if you encounter someone else’s data. Do not download it, disrupt the service or post sensitive details publicly. If you suspect your account is compromised, reset your password and contact us.',
    ] },
  ]} />;
}

export function DataRights() {
  return <LegalPage title="Data Protection & User Rights" updated={updated} sections={[
    { heading: 'View and correct information', body: [
      'Open your portfolio to review and edit profile details. Use the Privacy tab in Settings to change profile visibility. Review published projects, posts and shared snippets separately.',
    ] },
    { heading: 'Request access or a copy', body: [
      'Email us from your registered address with the subject “Data request”. Tell us your username, the information involved and what you want us to do. We may need to confirm account ownership. Never send your password or a sign-in code.',
      'Depending on the law that applies to you, you may request access, correction, erasure, portability or restricted processing, object to processing, withdraw consent or nominate a representative. Withdrawing consent does not undo earlier processing.',
    ] },
    { heading: 'Delete your account', body: [
      'Save a copy of your work first. In Settings, choose Privacy, select Delete Account and follow the confirmation steps. This action is irreversible. If deletion fails or you cannot sign in, contact us. Provider backups and records needed for legal obligations may remain. Other people’s copies are outside our control.',
    ] },
    { heading: 'Raise a grievance', body: [
      'Send unresolved requests to the contact below with the subject “Privacy grievance”. Include your previous request date. Applicable rights and complaint routes depend on your location, including provisions of India’s Digital Personal Data Protection Act, 2023 as they take effect. You may contact the relevant data protection authority where available.',
    ] },
  ]}><Link className="mt-6 inline-block underline" to="/settings">Open Settings</Link></LegalPage>;
}

export function Cookies() {
  return <LegalPage title="Cookie Policy" updated={updated} sections={[
    { heading: 'Sign-in and preferences', body: [
      'Supabase stores session information in browser storage so you can stay signed in across visits. Sessions can expire, refresh or end when you sign out. The sidebar component may set a preference cookie for up to seven days.',
    ] },
    { heading: 'Search and editor data', body: [
      'Bell badge preferences are saved per account in local storage until reset or cleared. Search remembers up to five selected results for this browser tab. You can clear them from the search dialog. Some editor tools use local storage for bookmarks, recent files or pending edits. Local storage can remain until removed.',
    ] },
    { heading: 'Other services', body: [
      'The app does not set advertising cookies. Hosts and embedded services may use their own storage for delivery or security. External links open under the destination site’s policies.',
    ] },
    { heading: 'Clear this device', body: [
      'Save pending work and sign out before clearing site data in your browser settings. Clearing storage can remove unsynced edits and preferences. It does not delete your account or work already saved on the server.',
    ] },
  ]} />;
}
