import { LegalPage } from '@/components/LegalPage';

export default function Privacy() {
  return <LegalPage title="Privacy Policy" updated="December 13, 2026" sections={[
    { heading: 'Who runs the service', body: [
      'The Night Club operates from Telangana, India. We help developers work together and publish portfolios. The service is not intended for children under 13. Local rules may require a higher age or parental consent.',
    ] },
    { heading: 'What we collect and why', body: [
      'Supabase Auth processes your email and credentials to create your account, confirm your email, restore access and maintain a session. Our hosting and authentication providers may record IP addresses, browser information, timestamps and request failures for delivery and security.',
      'You choose which profile details to add, including photos, work history, education, skills and repository links. We use them to display your portfolio and help others find your work.',
      'We store project files, shared snippets, messages, posts, connections and invitations to provide the features you use. A collaboration room can transmit your edits, cursor, display name and presence to other participants.',
    ] },
    { heading: 'Who can see your work', body: [
      'Public portfolios, published projects, community posts and shared links can reach people outside your team. Changing profile visibility does not retract other publications or copies. Room participants can copy what you share. Avoid including passwords or confidential material.',
    ] },
    { heading: 'Service providers and transfers', body: [
      'Supabase handles authentication, database records, file storage and real-time updates. Hosting providers deliver the site. External fonts and editor assets may send your browser’s IP address and request details to their providers. Providers may process information outside India.',
      'JavaScript and TypeScript snippets run in the browser. Saving files, collaborating and requesting server-side format checks can send content to the backend. If AI chat is enabled, submitted messages go through the Lovable AI gateway to a model provider and chat history may be stored.',
      'We do not sell personal information. We may disclose information to comply with legal duties or protect people and the service.',
    ] },
    { heading: 'Retention and choices', body: [
      'Account data and saved work generally remain while your account or publication is active. Account deletion requests removal of linked records. Provider logs, backups, legal records and copies others made can persist. We have not established a uniform deletion period across providers.',
      'Use Settings to adjust profile visibility or request account deletion. See Data Protection & User Rights for requests and the Cookie Policy for device storage. We update the date on this page when the policy changes.',
    ] },
  ]} />;
}
