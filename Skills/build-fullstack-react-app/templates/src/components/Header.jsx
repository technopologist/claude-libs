import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate, useSearchParams } from 'react-router-dom';
import { DOMAIN, capitalize } from '../config/domain';

export default function Header() {
  const [params] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') ?? '');
  const navigate = useNavigate();

  // Keep the box in sync when the URL changes (e.g. "clear filters").
  useEffect(() => {
    setQuery(params.get('q') ?? '');
  }, [params]);

  const onSubmit = (e) => {
    e.preventDefault();
    const next = new URLSearchParams(params);
    if (query.trim()) next.set('q', query.trim());
    else next.delete('q');
    navigate({ pathname: '/', search: next.toString() });
  };

  return (
    <header className="header">
      <div className="container header-inner">
        <Link to="/" className="logo">{DOMAIN.emoji} {DOMAIN.appName}</Link>

        <form className="search" onSubmit={onSubmit} role="search">
          <input
            type="search"
            placeholder={`Search ${DOMAIN.resource.plural}…`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={`Search ${DOMAIN.resource.plural}`}
          />
          <button type="submit" aria-label="Search">🔍</button>
        </form>

        <nav className="nav">
          <NavLink to="/bookings">My {capitalize(DOMAIN.booking.plural)}</NavLink>
        </nav>
      </div>
    </header>
  );
}
