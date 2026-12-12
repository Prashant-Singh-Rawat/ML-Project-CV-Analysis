import React from 'react';
import { motion } from 'framer-motion';

/**
 * Shared editorial page header matching TonyCV's warm cream & pastel design system.
 */
export default function EditorialPageHeader({
  badge,
  badgeBg = '#E7EDFF',
  badgeColor = '#3569F6',
  title,
  subtitle,
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="text-center mb-10 sm:mb-12"
    >
      {badge && (
        <span
          className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] px-4 py-1.5 rounded-full mb-4 border border-[#101114]/8"
          style={{ backgroundColor: badgeBg, color: badgeColor }}
        >
          {badge}
        </span>
      )}
      <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-[-0.035em] text-[#101114] mb-3 leading-[1.08]">
        {title}
      </h1>
      {subtitle && (
        <p className="text-[#525560] text-base sm:text-lg max-w-2xl mx-auto leading-relaxed">
          {subtitle}
        </p>
      )}
    </motion.div>
  );
}
