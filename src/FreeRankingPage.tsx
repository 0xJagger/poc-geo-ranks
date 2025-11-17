import { useState } from 'react'
import './FreeRankingPage.css'
import { useGRC20 } from './useGRC20'
import type { 
  ItemEntity, 
  RankListEntity, 
  KnowledgeGraph, 
  PropertyGraph,
  PropertyGraphEntity,
  PropertyGraphRelation
} from './types'

interface FreeRankingPageProps {
  rankListEntity: RankListEntity
  initialItems: ItemEntity[]
  onBack: () => void
}

export function FreeRankingPage({ rankListEntity, initialItems, onBack }: FreeRankingPageProps) {
  // Track scores for each item (only ranked items have scores)
  const [itemScores, setItemScores] = useState<Map<string, number>>(new Map())
  
  // Track which items are ranked (in the ranking area)
  const [rankedItemIds, setRankedItemIds] = useState<Set<string>>(new Set())
  
  const [draggedItem, setDraggedItem] = useState<ItemEntity | null>(null)
  const [dragOverItemId, setDragOverItemId] = useState<string | null>(null)
  const [dragOverPosition, setDragOverPosition] = useState<'above' | 'below' | null>(null)

  // GRC-20 integration
  const {
    isPreparing,
    isSending,
    saveRank,
  } = useGRC20()

  // Build knowledge graph from current scores
  const buildGraph = (): KnowledgeGraph => {
    const relations = []
    
    for (const itemId of rankedItemIds) {
      const score = itemScores.get(itemId)
      if (score !== undefined && score >= 0) {
        relations.push({
          id: crypto.randomUUID(),
          from: rankListEntity.id,
          to: itemId,
          score: score,
        })
      }
    }

    return {
      entities: [rankListEntity, ...initialItems],
      relations,
    }
  }

  const handleDragStart = (item: ItemEntity) => {
    setDraggedItem(item)
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
  }

  const handleDropToRanked = () => {
    if (!draggedItem) return

    // Add to ranked area if not already there
    if (!rankedItemIds.has(draggedItem.id)) {
      setRankedItemIds(new Set([...rankedItemIds, draggedItem.id]))
      // When dropping into the area (not on a specific item), place at bottom
      // Use midpoint between 0 and the lowest score, or just 0 if no items
      const existingScores = Array.from(itemScores.values()).filter(s => s !== undefined)
      let scoreToAssign = 0
      if (existingScores.length > 0) {
        const minScore = Math.min(...existingScores)
        scoreToAssign = Math.round(((0 + minScore) / 2) * 100) / 100
      }
      setItemScores(new Map(itemScores.set(draggedItem.id, scoreToAssign)))
    }
    
    setDraggedItem(null)
  }

  const handleDropToUnranked = () => {
    if (!draggedItem) return

    // Remove from ranked area
    const newRankedIds = new Set(rankedItemIds)
    newRankedIds.delete(draggedItem.id)
    setRankedItemIds(newRankedIds)
    
    // Remove score
    const newScores = new Map(itemScores)
    newScores.delete(draggedItem.id)
    setItemScores(newScores)
    
    setDraggedItem(null)
    setDragOverItemId(null)
  }

  const handleDragEnterItem = (item: ItemEntity, e: React.DragEvent) => {
    if (!draggedItem || draggedItem.id === item.id) return
    
    // Determine if hovering over top or bottom half of item
    const rect = e.currentTarget.getBoundingClientRect()
    const midpoint = rect.top + rect.height / 2
    const position = e.clientY < midpoint ? 'above' : 'below'
    
    setDragOverItemId(item.id)
    setDragOverPosition(position)
  }

  const handleDragOverItem = (item: ItemEntity, e: React.DragEvent) => {
    e.preventDefault()
    if (!draggedItem || draggedItem.id === item.id) return
    
    // Continuously update position while dragging over
    const rect = e.currentTarget.getBoundingClientRect()
    const midpoint = rect.top + rect.height / 2
    const position = e.clientY < midpoint ? 'above' : 'below'
    
    if (dragOverPosition !== position) {
      setDragOverPosition(position)
    }
  }

  const handleDragLeave = () => {
    setDragOverItemId(null)
    setDragOverPosition(null)
  }

  const handleDropOnItem = (targetItem: ItemEntity) => {
    if (!draggedItem || draggedItem.id === targetItem.id) {
      setDragOverItemId(null)
      setDragOverPosition(null)
      return
    }

    // Find the sorted list of ranked items
    const sortedItems = [...getRankedItems()].sort((a, b) => {
      const scoreA = itemScores.get(a.id)
      const scoreB = itemScores.get(b.id)
      const numA = scoreA !== undefined ? scoreA : 0
      const numB = scoreB !== undefined ? scoreB : 0
      return numB - numA
    })
    
    const draggedIndex = sortedItems.findIndex(item => item.id === draggedItem.id)
    const targetIndex = sortedItems.findIndex(item => item.id === targetItem.id)
    
    // Determine where to insert based on drop position
    let itemAbove: ItemEntity | null = null
    let itemBelow: ItemEntity | null = null
    
    if (dragOverPosition === 'above') {
      // Inserting above target item
      itemAbove = targetIndex > 0 ? sortedItems[targetIndex - 1] : null
      itemBelow = targetItem
      
      // Check if already in correct position
      if (draggedIndex !== -1 && draggedIndex === targetIndex - 1) {
        setDraggedItem(null)
        setDragOverItemId(null)
        setDragOverPosition(null)
        return
      }
    } else {
      // Inserting below target item (dragOverPosition === 'below')
      itemAbove = targetItem
      itemBelow = targetIndex < sortedItems.length - 1 ? sortedItems[targetIndex + 1] : null
      
      // Check if already in correct position
      if (draggedIndex !== -1 && draggedIndex === targetIndex + 1) {
        setDraggedItem(null)
        setDragOverItemId(null)
        setDragOverPosition(null)
        return
      }
    }
    
    // Calculate the score based on the items above and below
    let scoreToAssign: number
    
    if (itemAbove && itemBelow) {
      // Between two items - skip if one of them is the dragged item itself
      if (itemAbove.id === draggedItem.id || itemBelow.id === draggedItem.id) {
        setDraggedItem(null)
        setDragOverItemId(null)
        setDragOverPosition(null)
        return
      }
      const scoreAbove = itemScores.get(itemAbove.id) || 0
      const scoreBelow = itemScores.get(itemBelow.id) || 0
      scoreToAssign = Math.round(((scoreAbove + scoreBelow) / 2) * 100) / 100
    } else if (!itemAbove && itemBelow) {
      // At the top - midpoint between 100 and item below
      const scoreBelow = itemScores.get(itemBelow.id) || 0
      scoreToAssign = Math.round(((100 + scoreBelow) / 2) * 100) / 100
    } else if (itemAbove && !itemBelow) {
      // At the bottom - midpoint between item above and 0
      const scoreAbove = itemScores.get(itemAbove.id) || 0
      scoreToAssign = Math.round(((scoreAbove + 0) / 2) * 100) / 100
    } else {
      // Only item in list - use 50 as default
      scoreToAssign = 50
    }

    // Update the dragged item's score
    const newScores = new Map(itemScores)
    newScores.set(draggedItem.id, scoreToAssign)
    setItemScores(newScores)

    // Ensure the item is in ranked area
    if (!rankedItemIds.has(draggedItem.id)) {
      setRankedItemIds(new Set([...rankedItemIds, draggedItem.id]))
    }

    setDraggedItem(null)
    setDragOverItemId(null)
    setDragOverPosition(null)
  }

  const handleScoreChange = (itemId: string, value: string) => {
    if (value === '') {
      // Allow blank/empty value while user is typing
      const newScores = new Map(itemScores)
      newScores.delete(itemId)
      setItemScores(newScores)
    } else {
      const numValue = parseFloat(value)
      if (!isNaN(numValue) && numValue >= 0) {
        // Round to 2 decimal places
        const roundedValue = Math.round(numValue * 100) / 100
        setItemScores(new Map(itemScores.set(itemId, roundedValue)))
      }
    }
  }

  const handleReset = () => {
    setItemScores(new Map())
    setRankedItemIds(new Set())
  }

  const getRankedCount = () => {
    return rankedItemIds.size
  }

  const getRankedItems = (): ItemEntity[] => {
    return initialItems.filter(item => rankedItemIds.has(item.id))
  }

  const getUnrankedItems = (): ItemEntity[] => {
    return initialItems.filter(item => !rankedItemIds.has(item.id))
  }

  const convertToPropertyGraph = (): PropertyGraph => {
    const graph = buildGraph()
    
    const propertyEntities: PropertyGraphEntity[] = graph.entities.map(entity => {
      if ('rank_type' in entity && entity.rank_type === 'weighted_rank') {
        return {
          id: entity.id,
          properties: {
            name: entity.name,
            rank_type: entity.rank_type,
          },
        }
      } else if ('emoji' in entity) {
        return {
          id: entity.id,
          properties: {
            name: entity.name,
          },
        }
      }
      return { id: entity.id, properties: {} }
    })

    const propertyRelations: PropertyGraphRelation[] = graph.relations.map(relation => ({
      id: relation.id,
      from: relation.from,
      to: relation.to,
      properties: {
        score: relation.score,
      },
    }))

    return {
      entities: propertyEntities,
      relations: propertyRelations,
    }
  }


  const handleSaveRank = async () => {
    if (getRankedCount() === 0) {
      alert('Please assign scores to some items before saving!')
      return
    }

    try {
      const propertyGraph = convertToPropertyGraph()
      // Using a dummy author address for now - you can replace this with actual wallet address
      const authorAddress = '0x0000000000000000000000000000000000000000' as `0x${string}`
      
      await saveRank(propertyGraph, authorAddress, {
        title: rankListEntity?.name,
        description: `Free scoring list with ${getRankedCount()} ranked items`,
      })
      
      alert('✅ Rank sent successfully!')
    } catch (error: any) {
      console.error('Send error:', error)
      alert(`❌ Failed to send rank: ${error.message}`)
    }
  }

  const graph = buildGraph()
  const rankedCount = getRankedCount()
  const rankedItems = getRankedItems()
  const unrankedItems = getUnrankedItems()

  // Sort ranked items by score (descending), treat undefined as 0
  const sortedRankedItems = [...rankedItems].sort((a, b) => {
    const scoreA = itemScores.get(a.id)
    const scoreB = itemScores.get(b.id)
    const numA = scoreA !== undefined ? scoreA : 0
    const numB = scoreB !== undefined ? scoreB : 0
    return numB - numA
  })

  return (
    <div className="app free-ranking-page">
      <div className="header">
        <div className="header-left">
          <button className="back-button" onClick={onBack}>
            ← Back
          </button>
          <h1>🔢 {rankListEntity.name}</h1>
          <span className="mode-badge">Free Scoring</span>
        </div>
        <div className="header-actions">
          <button 
            className="publish-button" 
            onClick={handleSaveRank}
            disabled={isPreparing || isSending}
          >
            {isPreparing || isSending ? '📤 Sending...' : '📤 Send Rank'}
          </button>
          <button className="reset-button" onClick={handleReset}>
            Reset All
          </button>
        </div>
      </div>

      <div className="graph-info">
        <div className="graph-stat">
          <strong>Total Items:</strong> {initialItems.length}
        </div>
        <div className="graph-stat">
          <strong>Items Ranked:</strong> {rankedCount}
        </div>
        <div className="graph-stat">
          <strong>Relations:</strong> {graph.relations.length}
        </div>
      </div>

      <div className="free-ranking-content">
        <div className="ranking-instructions">
          <h2>Drag & Drop with Custom Scores</h2>
          <p>Drag items to the ranking area, then assign custom scores (0 or higher). Higher scores = better ranking.</p>
          <p style={{ fontSize: '0.95rem', marginTop: '0.5rem', color: 'rgba(255, 255, 255, 0.7)' }}>
            💡 Tip: Hover over top/bottom half of items to drop above/below. Score = midpoint between neighbors. Empty area = bottom!
          </p>
        </div>

        <div className="ranked-area-section">
          <h3>📊 Ranked Items</h3>
          <div
            className={`ranked-area ${draggedItem ? 'drag-active' : ''}`}
            onDragOver={handleDragOver}
            onDrop={handleDropToRanked}
          >
            {sortedRankedItems.length === 0 && (
              <div className="empty-message">Drag items here to rank them</div>
            )}
            {sortedRankedItems.map(item => {
              const score = itemScores.get(item.id)
              const displayValue = score !== undefined ? score.toFixed(2) : ''
              const isDraggedOver = dragOverItemId === item.id
              const dragPosition = isDraggedOver ? dragOverPosition : null
              
              return (
                <div
                  key={item.id}
                  className={`ranked-item ${isDraggedOver ? `drag-over-${dragPosition}` : ''}`}
                  draggable
                  onDragStart={() => handleDragStart(item)}
                  onDragEnter={(e) => handleDragEnterItem(item, e)}
                  onDragLeave={handleDragLeave}
                  onDragOver={(e) => handleDragOverItem(item, e)}
                  onDrop={(e) => {
                    e.stopPropagation()
                    handleDropOnItem(item)
                  }}
                >
                  <div className="item-info">
                    <span className="item-emoji">{item.emoji}</span>
                    <span className="item-name">{item.name}</span>
                  </div>
                  <div className="score-input-wrapper">
                    <label htmlFor={`score-${item.id}`}>Score:</label>
                    <input
                      id={`score-${item.id}`}
                      type="number"
                      min="0"
                      step="0.01"
                      value={displayValue}
                      placeholder="0"
                      onChange={(e) => handleScoreChange(item.id, e.target.value)}
                      className="score-input"
                      onClick={(e) => e.stopPropagation()}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <div className="unranked-section">
          <h3>Unranked Items</h3>
          <div
            className={`unranked-pool ${draggedItem ? 'drag-active' : ''}`}
            onDragOver={handleDragOver}
            onDrop={handleDropToUnranked}
          >
            {unrankedItems.length === 0 && (
              <div className="empty-message">All items ranked!</div>
            )}
            {unrankedItems.map(item => (
              <div
                key={item.id}
                className="item"
                draggable
                onDragStart={() => handleDragStart(item)}
              >
                <span className="item-emoji">{item.emoji}</span>
                <span className="item-label">{item.name}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

