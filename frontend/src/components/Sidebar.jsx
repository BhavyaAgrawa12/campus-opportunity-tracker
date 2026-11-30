import React from 'react';

export default function Sidebar({
  activeTab,
  setActiveTab,
  savedCount = 0,
  applicationsCount = 0,
  onOpenAdmin,
  onOpenEmailModal,
  isOpenMobile,
  onCloseMobile,
}) {
  const navItems = [
    {
      id: 'radar',
      label: 'Browse opportunities',
      icon: 'radar',
      badge: null,
    },
    {
      id: 'pipeline',
      label: 'Applications',
      icon: 'view_kanban',
      badge: applicationsCount > 0 ? applicationsCount : null,
      badgeColor: 'bg-primary-container text-on-primary',
    },
    {
      id: 'saved',
      label: 'Saved',
      icon: 'bookmark',
      badge: savedCount > 0 ? savedCount : null,
      badgeColor: 'bg-surface-container-highest text-secondary',
    },
    {
      id: 'scrapers',
      label: 'Sources',
      icon: 'hub',
      badge: null,
      badgeColor: 'bg-tertiary-container/30 text-tertiary',
    },
  ];

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpenMobile && (
        <div
          onClick={onCloseMobile}
          aria-hidden="true"
          className="fixed inset-0 z-40 bg-black/75 backdrop-blur-sm lg:hidden"
        />
      )}

      <aside
        aria-label="Sidebar navigation"
        className={`fixed left-0 top-0 h-full w-64 max-w-[82vw] bg-surface-container-lowest z-50 lg:z-40 flex flex-col justify-between pt-16 lg:pt-20 pb-6 px-4 border-r border-hairline transition-transform duration-200 overflow-y-auto overflow-x-hidden lg:translate-x-0 ${
          isOpenMobile ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col gap-5 sm:gap-6 min-w-0">
          {/* Header indicator & mobile close button */}
          <div className="px-3 flex items-center justify-between gap-2 min-w-0">
            <span className="font-mono-micro text-mono-micro text-on-surface-variant uppercase tracking-wider truncate">
              Workspace
            </span>
            <div className="flex items-center gap-2 flex-shrink-0">
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="lg:hidden min-h-8 min-w-8 p-1.5 rounded-md text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
          </div>

          {/* Navigation links */}
          <nav className="flex flex-col gap-1.5 min-w-0">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => {
                    setActiveTab(item.id);
                    if (onCloseMobile) onCloseMobile();
                  }}
                  className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg transition-all text-left min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
                    isActive
                      ? 'bg-surface-container-high text-primary font-semibold shadow-sm border-l-2 border-primary'
                      : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface text-body-sm'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="material-symbols-outlined text-[18px] flex-shrink-0">
                      {item.icon}
                    </span>
                    <span className="text-body-sm truncate">{item.label}</span>
                  </div>
                  {item.badge !== null && (
                    <span
                      className={`font-mono-micro text-mono-micro px-1.5 py-0.5 rounded font-bold flex-shrink-0 ${
                        item.badgeColor || 'bg-surface-container-highest text-secondary'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Status Block */}
        <div className="flex flex-col gap-2.5 px-1 pt-4 min-w-0">
          {onOpenEmailModal && (
          <button
            type="button"
            onClick={() => {
              if (onOpenEmailModal) onOpenEmailModal();
              if (onCloseMobile) onCloseMobile();
            }}
            className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-all text-body-sm min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            <span className="flex items-center gap-2 min-w-0">
              <span className="material-symbols-outlined text-[16px] text-tertiary flex-shrink-0">
                mark_email_read
              </span>
              <span className="truncate">Nomination Mailbox</span>
            </span>
            <span className="font-mono-micro text-[10px] text-secondary flex-shrink-0">
              IMAP
            </span>
          </button>

          )}

          {onOpenAdmin && (
          <button
            type="button"
            onClick={() => {
              if (onOpenAdmin) onOpenAdmin();
              if (onCloseMobile) onCloseMobile();
            }}
            className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-all text-body-sm min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            <span className="flex items-center gap-2 min-w-0">
              <span className="material-symbols-outlined text-[16px] text-primary flex-shrink-0">
                shield
              </span>
              <span className="truncate">Admin Console</span>
            </span>
            <span className="material-symbols-outlined text-[14px] text-on-surface-variant flex-shrink-0">
              lock
            </span>
          </button>
          )}
        </div>
      </aside>
    </>
  );
}
