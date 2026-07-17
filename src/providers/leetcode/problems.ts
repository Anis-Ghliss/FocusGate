import type { Category, Difficulty } from '@/types'

export interface LeetCodeProblem {
  slug: string
  title: string
  difficulty: Difficulty
  category: Exclude<Category, 'random'>
}

export const problemUrl = (p: LeetCodeProblem) => `https://leetcode.com/problems/${p.slug}/`

/** Curated offline catalog so no network call is needed to pick a problem. */
export const PROBLEMS: LeetCodeProblem[] = [
  // arrays
  { slug: 'two-sum', title: 'Two Sum', difficulty: 'easy', category: 'arrays' },
  { slug: 'best-time-to-buy-and-sell-stock', title: 'Best Time to Buy and Sell Stock', difficulty: 'easy', category: 'arrays' },
  { slug: 'contains-duplicate', title: 'Contains Duplicate', difficulty: 'easy', category: 'arrays' },
  { slug: 'product-of-array-except-self', title: 'Product of Array Except Self', difficulty: 'medium', category: 'arrays' },
  { slug: 'container-with-most-water', title: 'Container With Most Water', difficulty: 'medium', category: 'arrays' },
  { slug: '3sum', title: '3Sum', difficulty: 'medium', category: 'arrays' },
  { slug: 'subarray-sum-equals-k', title: 'Subarray Sum Equals K', difficulty: 'medium', category: 'arrays' },
  { slug: 'first-missing-positive', title: 'First Missing Positive', difficulty: 'hard', category: 'arrays' },
  { slug: 'trapping-rain-water', title: 'Trapping Rain Water', difficulty: 'hard', category: 'arrays' },
  // strings
  { slug: 'valid-anagram', title: 'Valid Anagram', difficulty: 'easy', category: 'strings' },
  { slug: 'valid-palindrome', title: 'Valid Palindrome', difficulty: 'easy', category: 'strings' },
  { slug: 'longest-substring-without-repeating-characters', title: 'Longest Substring Without Repeating Characters', difficulty: 'medium', category: 'strings' },
  { slug: 'longest-palindromic-substring', title: 'Longest Palindromic Substring', difficulty: 'medium', category: 'strings' },
  { slug: 'group-anagrams', title: 'Group Anagrams', difficulty: 'medium', category: 'strings' },
  { slug: 'minimum-window-substring', title: 'Minimum Window Substring', difficulty: 'hard', category: 'strings' },
  // trees
  { slug: 'invert-binary-tree', title: 'Invert Binary Tree', difficulty: 'easy', category: 'trees' },
  { slug: 'maximum-depth-of-binary-tree', title: 'Maximum Depth of Binary Tree', difficulty: 'easy', category: 'trees' },
  { slug: 'validate-binary-search-tree', title: 'Validate Binary Search Tree', difficulty: 'medium', category: 'trees' },
  { slug: 'binary-tree-level-order-traversal', title: 'Binary Tree Level Order Traversal', difficulty: 'medium', category: 'trees' },
  { slug: 'lowest-common-ancestor-of-a-binary-tree', title: 'Lowest Common Ancestor of a Binary Tree', difficulty: 'medium', category: 'trees' },
  { slug: 'binary-tree-maximum-path-sum', title: 'Binary Tree Maximum Path Sum', difficulty: 'hard', category: 'trees' },
  { slug: 'serialize-and-deserialize-binary-tree', title: 'Serialize and Deserialize Binary Tree', difficulty: 'hard', category: 'trees' },
  // graphs
  { slug: 'flood-fill', title: 'Flood Fill', difficulty: 'easy', category: 'graphs' },
  { slug: 'number-of-islands', title: 'Number of Islands', difficulty: 'medium', category: 'graphs' },
  { slug: 'course-schedule', title: 'Course Schedule', difficulty: 'medium', category: 'graphs' },
  { slug: 'clone-graph', title: 'Clone Graph', difficulty: 'medium', category: 'graphs' },
  { slug: 'rotting-oranges', title: 'Rotting Oranges', difficulty: 'medium', category: 'graphs' },
  { slug: 'word-ladder', title: 'Word Ladder', difficulty: 'hard', category: 'graphs' },
  { slug: 'alien-dictionary', title: 'Alien Dictionary', difficulty: 'hard', category: 'graphs' },
  // dp
  { slug: 'climbing-stairs', title: 'Climbing Stairs', difficulty: 'easy', category: 'dp' },
  { slug: 'house-robber', title: 'House Robber', difficulty: 'medium', category: 'dp' },
  { slug: 'coin-change', title: 'Coin Change', difficulty: 'medium', category: 'dp' },
  { slug: 'longest-increasing-subsequence', title: 'Longest Increasing Subsequence', difficulty: 'medium', category: 'dp' },
  { slug: 'unique-paths', title: 'Unique Paths', difficulty: 'medium', category: 'dp' },
  { slug: 'edit-distance', title: 'Edit Distance', difficulty: 'hard', category: 'dp' },
  { slug: 'regular-expression-matching', title: 'Regular Expression Matching', difficulty: 'hard', category: 'dp' },
]

export function pickProblem(
  difficulty: Difficulty,
  categories: Category[],
  random: () => number = Math.random,
): LeetCodeProblem {
  const wantAny = categories.length === 0 || categories.includes('random')
  let pool = PROBLEMS.filter(
    (p) => p.difficulty === difficulty && (wantAny || categories.includes(p.category)),
  )
  if (pool.length === 0) pool = PROBLEMS.filter((p) => p.difficulty === difficulty)
  if (pool.length === 0) pool = PROBLEMS
  return pool[Math.floor(random() * pool.length)]!
}
