import React from 'react';

const Modal = ({ isOpen, onClose, title, children }) => {
  if (!isOpen) return null;

  return (
    // Overlay: bottom sheet di mobile, dialog tengah di layar lebar.
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#00000030] transition-opacity duration-300 sm:items-center sm:p-4"
      onClick={onClose}
    >
      {/* Box Modal */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        className="flex max-h-[92vh] w-full max-w-md transform flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl transition-all duration-300 sm:rounded-lg"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-shrink-0 items-center justify-between gap-3 border-b border-gray-200 px-4 pb-3 pt-4 sm:px-6 sm:pb-4 sm:pt-5">
          <h3 className="min-w-0 truncate text-lg font-semibold text-gray-900">
            {title}
          </h3>
          <button
            type="button"
            aria-label="Tutup"
            className="-mr-1 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-2xl font-bold leading-none text-gray-400 transition hover:bg-gray-100 hover:text-gray-600 focus:outline-none sm:h-auto sm:w-auto sm:bg-transparent"
            onClick={onClose}
          >
            &times;
          </button>
        </div>

        {/* Body (Tempat Form / Children) */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:pb-4">
          {children}
        </div>
      </div>
    </div>
  );
};

export default Modal;
