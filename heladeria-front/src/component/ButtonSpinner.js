import React from 'react';

export default function ButtonSpinner({ className = 'loading loading-spinner loading-sm' }) {
  return <span className={className} aria-hidden="true" />;
}
