import { DOMAIN } from '../config/domain';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <span>© {new Date().getFullYear()} {DOMAIN.appName}</span>
        <span>All times shown in {DOMAIN.timezone.replace(/_/g, ' ')} time</span>
      </div>
    </footer>
  );
}
