import React, { useEffect, useState } from 'react';
import { Tent } from 'lucide-react';

interface GearImageProps {
  src: string;
  alt: string;
  className?: string;
}

export const GearImage: React.FC<GearImageProps> = ({ src, alt, className = '' }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#0e4a38] text-[#e4f3ed] p-3 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Tent className="w-7 h-7 mb-1 opacity-85" />
        <span className="text-[11px] font-medium leading-tight line-clamp-2">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
