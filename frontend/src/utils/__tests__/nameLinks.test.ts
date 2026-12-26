import { describe, it, expect } from 'vitest';
import { categoryRenameWarning, groupRenameWarning, rentPartOf, subscriptionPartOf } from '../nameLinks';

describe('renames that change an overview figure', () => {
  it('a group warns only when the new name loses its keyword', () => {
    expect(groupRenameWarning('ค่ากิน', 'ค่าอาหาร')).toBeNull(); // both are food names
    expect(groupRenameWarning('ค่ากิน', 'มื้อต่างๆ')).toContain('ค่าอาหาร');
    expect(groupRenameWarning('ค่าหอ/ที่พัก', 'บ้าน')).toContain('ค่าที่พัก');
    expect(groupRenameWarning('บริการรายเดือน', 'แอป')).toContain('บริการรายเดือน');
    expect(groupRenameWarning('งานอดิเรก', 'อะไรก็ได้')).toBeNull();
  });

  it('the four home bills are found by their exact name', () => {
    expect(rentPartOf('ค่าไฟ')).toBe('electricity');
    expect(rentPartOf('ค่าไฟฟ้า')).toBeUndefined();
    expect(categoryRenameWarning('ค่าไฟ', 'ค่าไฟฟ้า', 'ค่าหอ/ที่พัก')).not.toBeNull();
    expect(categoryRenameWarning('อาหาร', 'ข้าว', 'ค่ากิน')).toBeNull();
  });

  it('subscription kinds matter only inside the subscription group', () => {
    expect(subscriptionPartOf('ซอฟต์แวร์ & AI')).toBe('software');
    expect(categoryRenameWarning('ซอฟต์แวร์ & AI', 'โปรแกรม', 'บริการรายเดือน')).toContain('อื่นๆ');
    expect(categoryRenameWarning('ซอฟต์แวร์ & AI', 'Software', 'บริการรายเดือน')).toBeNull();
    expect(categoryRenameWarning('ซอฟต์แวร์ & AI', 'โปรแกรม', 'ไอที')).toBeNull();
  });
});
