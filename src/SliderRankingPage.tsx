import { useState } from 'react'
import './SliderRankingPage.css'
import { Slider } from '@mui/material'
import { useGRC20 } from './useGRC20'
import type { 
  ItemEntity, 
  RankListEntity, 
  KnowledgeGraph, 
  PropertyGraph,
  PropertyGraphEntity,
  PropertyGraphRelation
} from './types'

interface SliderRankingPageProps {
  rankListEntity: RankListEntity
  initialItems: ItemEntity[]
  onBack: () => void
}

export function SliderRankingPage({ rankListEntity, initialItems, onBack }: SliderRankingPageProps) {
  // Track scores for each item (1-100 scale)
  const [itemScores, setItemScores] = useState<Map<string, number>>(new Map())
  
  // Track which items are ranked (in the ranking area)
  const [rankedItemIds, setRankedItemIds] = useState<Set<string>>(new Set())
  
  // Track which item is currently being adjusted (to prevent re-sorting while sliding)
  const [activeSliderItemId, setActiveSliderItemId] = useState<string | null>(null)
  
  // Track sorted order - only update when slider is released
  const [sortedItemOrder, setSortedItemOrder] = useState<string[]>([])
  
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
      if (score !== undefined) {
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
      const newRankedIds = new Set([...rankedItemIds, draggedItem.id])
      setRankedItemIds(newRankedIds)
      
      // When dropping into the area (not on a specific item), place at bottom
      // Use midpoint between 1 (min) and the lowest score, or just 1 if no items
      const newScores = new Map(itemScores)
      if (!itemScores.has(draggedItem.id)) {
        const existingScores = Array.from(itemScores.values()).filter(s => s !== undefined)
        let scoreToAssign = 1
        if (existingScores.length > 0) {
          const minScore = Math.min(...existingScores)
          scoreToAssign = Math.round(((1 + minScore) / 2) * 100) / 100
        }
        newScores.set(draggedItem.id, scoreToAssign)
        setItemScores(newScores)
      }
      
      // Update sorted order
      updateSortedOrder(newRankedIds, newScores)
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
    
    // Update sorted order
    updateSortedOrder(newRankedIds, newScores)
    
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
      const scoreA = itemScores.get(a.id) || 50
      const scoreB = itemScores.get(b.id) || 50
      return scoreB - scoreA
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
      const scoreAbove = itemScores.get(itemAbove.id) || 50
      const scoreBelow = itemScores.get(itemBelow.id) || 50
      scoreToAssign = Math.round(((scoreAbove + scoreBelow) / 2) * 100) / 100
    } else if (!itemAbove && itemBelow) {
      // At the top - midpoint between 100 and item below
      const scoreBelow = itemScores.get(itemBelow.id) || 50
      scoreToAssign = Math.round(((100 + scoreBelow) / 2) * 100) / 100
    } else if (itemAbove && !itemBelow) {
      // At the bottom - midpoint between item above and 1
      const scoreAbove = itemScores.get(itemAbove.id) || 50
      scoreToAssign = Math.round(((scoreAbove + 1) / 2) * 100) / 100
    } else {
      // Only item in list - use 50 as default
      scoreToAssign = 50
    }

    // Update the dragged item's score
    const newScores = new Map(itemScores)
    newScores.set(draggedItem.id, scoreToAssign)
    setItemScores(newScores)

    // Ensure the item is in ranked area
    const newRankedIds = rankedItemIds.has(draggedItem.id) 
      ? rankedItemIds 
      : new Set([...rankedItemIds, draggedItem.id])
    
    if (!rankedItemIds.has(draggedItem.id)) {
      setRankedItemIds(newRankedIds)
    }

    // Update sorted order
    updateSortedOrder(newRankedIds, newScores)

    setDraggedItem(null)
    setDragOverItemId(null)
    setDragOverPosition(null)
  }

  const handleScoreChange = (itemId: string, value: number) => {
    // Round to 2 decimal places
    const roundedValue = Math.round(value * 100) / 100
    setItemScores(new Map(itemScores.set(itemId, roundedValue)))
  }

  const handleSliderChangeStart = (itemId: string) => {
    setActiveSliderItemId(itemId)
  }

  const handleSliderChangeEnd = () => {
    setActiveSliderItemId(null)
    // Re-sort after slider is released
    updateSortedOrder(rankedItemIds, itemScores)
  }

  // Helper function to update the sorted order based on scores
  const updateSortedOrder = (rankedIds: Set<string>, scores: Map<string, number>) => {
    const items = initialItems.filter(item => rankedIds.has(item.id))
    const sorted = items.sort((a, b) => {
      const scoreA = scores.get(a.id) || 50
      const scoreB = scores.get(b.id) || 50
      return scoreB - scoreA
    })
    setSortedItemOrder(sorted.map(item => item.id))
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
      alert('Please rank some items before saving!')
      return
    }

    try {
      const propertyGraph = convertToPropertyGraph()
      // Using a dummy author address for now - you can replace this with actual wallet address
      const authorAddress = '0x0000000000000000000000000000000000000000' as `0x${string}`
      
      await saveRank(propertyGraph, authorAddress, {
        title: rankListEntity?.name,
        description: `Slider ranking (1-100) with ${getRankedCount()} ranked items`,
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

  // Use the stable sorted order (only updated when slider is released)
  const sortedRankedItems = activeSliderItemId
    ? // While sliding, use current stable order
      sortedItemOrder.map(id => initialItems.find(item => item.id === id)!).filter(Boolean)
    : // When not sliding, get fresh sorted list
      rankedItems.sort((a, b) => {
        const scoreA = itemScores.get(a.id) || 50
        const scoreB = itemScores.get(b.id) || 50
        return scoreB - scoreA
      })

  return (
    <div className="app slider-ranking-page">
      <div className="header">
        <div className="header-left">
          <button className="back-button" onClick={onBack}>
            ← Back
          </button>
          <h1>🎚️ {rankListEntity.name}</h1>
          <span className="mode-badge">Slider Mode</span>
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

      <div className="slider-ranking-content">
        <div className="ranking-instructions">
          <h2>Drag & Drop with Slider Scoring</h2>
          <p>Drag items to the ranking area, then use sliders to rate from 1-100. Higher scores = better ranking.</p>
          <p style={{ fontSize: '0.95rem', marginTop: '0.5rem', color: 'rgba(255, 255, 255, 0.7)' }}>
            💡 Tip: Hover over top/bottom half of items to drop above/below. Score = midpoint between neighbors. Empty area = bottom!
          </p>
        </div>

        <div className="ranked-area-section">
          <h3>🎚️ Ranked Items</h3>
          <div
            className={`ranked-area ${draggedItem ? 'drag-active' : ''}`}
            onDragOver={handleDragOver}
            onDrop={handleDropToRanked}
          >
            {sortedRankedItems.length === 0 && (
              <div className="empty-message">Drag items here to rank them</div>
            )}
            {sortedRankedItems.map(item => {
              const score = itemScores.get(item.id) || 50
              const displayScore = score.toFixed(2)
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
                  <div 
                    className="item-info"
                  >
                    <span className="item-emoji">{item.emoji}</span>
                    <span className="item-name">{item.name}</span>
                  </div>
                  <div 
                    className="slider-wrapper"
                    onMouseDown={(e) => e.stopPropagation()}
                    onTouchStart={(e) => e.stopPropagation()}
                  >
                    <span className="slider-label">1</span>
                    <Slider
                      value={score}
                      onChange={(_, newValue) => handleScoreChange(item.id, newValue as number)}
                      onChangeCommitted={() => handleSliderChangeEnd()}
                      onMouseDown={() => handleSliderChangeStart(item.id)}
                      onTouchStart={() => handleSliderChangeStart(item.id)}
                      min={1}
                      max={100}
                      step={0.01}
                      valueLabelDisplay="auto"
                      sx={{
                        flex: 1,
                        color: '#667eea',
                        '& .MuiSlider-thumb': {
                          width: 24,
                          height: 24,
                        },
                        '& .MuiSlider-track': {
                          height: 8,
                        },
                        '& .MuiSlider-rail': {
                          height: 8,
                          opacity: 0.3,
                        },
                        '& .MuiSlider-mark': {
                          display: 'none',
                        },
                      }}
                    />
                    <span className="slider-label">100</span>
                    <div 
                      className="score-badge"
                    >
                      {displayScore}
                    </div>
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

