import { useState } from 'react'
import './App.css'
import { HomePage } from './HomePage'
import { ModeSelection, type RankingMode } from './ModeSelection'
import { FreeRankingPage } from './FreeRankingPage'
import { SliderRankingPage } from './SliderRankingPage'
import RanksVisualizationPage from './RanksVisualizationPage'
import { getCategoryData } from './categoryData'
import { useGRC20 } from './useGRC20'
import type { 
  ItemEntity, 
  RankListEntity, 
  KnowledgeGraph, 
  TierMeta, 
  Relation,
  PropertyGraph,
  PropertyGraphEntity,
  PropertyGraphRelation
} from './types'

// Tier metadata for UI display (not entities, just display config)
const tierMetadata: TierMeta[] = [
  { label: 'S', score: 6, color: '#ff7f7f' },
  { label: 'A', score: 5, color: '#ffbf7f' },
  { label: 'B', score: 4, color: '#ffdf7f' },
  { label: 'C', score: 3, color: '#ffff7f' },
  { label: 'D', score: 2, color: '#bfff7f' },
  { label: 'F', score: 1, color: '#7fbfff' },
]

function App() {
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)
  const [selectedMode, setSelectedMode] = useState<RankingMode | null>(null)
  const [rankListEntity, setRankListEntity] = useState<RankListEntity | null>(null)
  const [initialItems, setInitialItems] = useState<ItemEntity[]>([])
  const [showVisualization, setShowVisualization] = useState(false)
  
  // Initialize Knowledge Graph (only for tier mode)
  const [graph, setGraph] = useState<KnowledgeGraph>({
    entities: [],
    relations: [],
  })

  const [draggedItem, setDraggedItem] = useState<ItemEntity | null>(null)
  
  // GRC-20 integration
  const {
    isPreparing,
    isSending,
    saveRank,
  } = useGRC20()
  
  const handleCategorySelect = (categoryId: string) => {
    const categoryData = getCategoryData(categoryId)
    if (!categoryData) return
    
    // Create RankList entity for this category
    const newRankListEntity: RankListEntity = {
      id: crypto.randomUUID(),
      name: categoryData.name,
      rank_type: 'weighted_rank',
    }
    
    setRankListEntity(newRankListEntity)
    setInitialItems(categoryData.items)
    setSelectedCategory(categoryId)
    // Don't initialize graph yet, wait for mode selection
  }

  const handleModeSelect = (mode: RankingMode, customName: string) => {
    setSelectedMode(mode)
    
    // Update rank list entity with custom name
    if (rankListEntity) {
      const updatedRankListEntity = {
        ...rankListEntity,
        name: customName,
      }
      setRankListEntity(updatedRankListEntity)
      
      // Initialize graph for tier mode
      if (mode === 'tier') {
        setGraph({
          entities: [updatedRankListEntity, ...initialItems],
          relations: [],
        })
      }
    }
  }
  
  const handleBackToHome = () => {
    setSelectedCategory(null)
    setSelectedMode(null)
    setRankListEntity(null)
    setInitialItems([])
    setGraph({
      entities: [],
      relations: [],
    })
  }

  const handleBackToModeSelection = () => {
    setSelectedMode(null)
    setGraph({
      entities: [],
      relations: [],
    })
  }
  
  // Show visualization page if requested
  if (showVisualization) {
    return <RanksVisualizationPage onBack={() => setShowVisualization(false)} />
  }

  // Show homepage if no category is selected
  if (!selectedCategory || !rankListEntity) {
    return <HomePage onSelectCategory={handleCategorySelect} onViewRanks={() => setShowVisualization(true)} />
  }

  // Show mode selection if mode not selected yet
  if (!selectedMode) {
    return (
      <ModeSelection
        categoryName={rankListEntity.name}
        onSelectMode={handleModeSelect}
        onBack={handleBackToHome}
      />
    )
  }

  // Show free ranking page for free mode
  if (selectedMode === 'free') {
    return (
      <FreeRankingPage
        rankListEntity={rankListEntity}
        initialItems={initialItems}
        onBack={handleBackToModeSelection}
      />
    )
  }

  // Show slider ranking page for slider mode
  if (selectedMode === 'slider') {
    return (
      <SliderRankingPage
        rankListEntity={rankListEntity}
        initialItems={initialItems}
        onBack={handleBackToModeSelection}
      />
    )
  }

  // Helper: Get all item entities
  const getItemEntities = (): ItemEntity[] => {
    return graph.entities.filter(
      (e): e is ItemEntity => 'emoji' in e
    )
  }

  // Helper: Get items for a specific tier score
  const getItemsForTierScore = (score: number): ItemEntity[] => {
    const itemIdsAtScore = graph.relations
      .filter(rel => rel.from === rankListEntity.id && rel.score === score)
      .map(rel => rel.to)
    return getItemEntities().filter(item => itemIdsAtScore.includes(item.id))
  }

  // Helper: Get unranked items (items with no relations)
  const getUnrankedItems = (): ItemEntity[] => {
    const rankedItemIds = graph.relations.map(rel => rel.to)
    return getItemEntities().filter(item => !rankedItemIds.includes(item.id))
  }

  // Helper: Generate unique relation ID
  const generateRelationId = () => {
    return crypto.randomUUID()
  }

  const handleDragStart = (item: ItemEntity) => {
    setDraggedItem(item)
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
  }

  const handleDrop = (targetScore: number | null) => {
    if (!draggedItem) return

    setGraph(prevGraph => {
      let newRelations = [...prevGraph.relations]

      // Remove existing relation for this item (if any)
      newRelations = newRelations.filter(rel => rel.to !== draggedItem.id)

      // If dropping into a tier (not unranked), create new relation
      if (targetScore !== null) {
        const newRelation: Relation = {
          id: generateRelationId(),
          from: rankListEntity.id,
          to: draggedItem.id,
          score: targetScore,
        }
        newRelations.push(newRelation)
      }

      return {
        ...prevGraph,
        relations: newRelations,
      }
    })

    setDraggedItem(null)
  }

  const handleReset = () => {
    if (!rankListEntity) return
    setGraph({
      entities: [rankListEntity, ...initialItems],
      relations: [],
    })
  }

  // Convert internal graph to property graph format
  const convertToPropertyGraph = (): PropertyGraph => {
    const propertyEntities: PropertyGraphEntity[] = graph.entities.map(entity => {
      if ('rank_type' in entity && entity.rank_type === 'weighted_rank') {
        // RankList entity
        return {
          id: entity.id,
          properties: {
            name: entity.name,
            rank_type: entity.rank_type,
          },
        }
      } else if ('emoji' in entity) {
        // Item entity (exclude emoji from export)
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
    if (graph.relations.length === 0) {
      alert('Please rank some items before saving!')
      return
    }

    try {
      const propertyGraph = convertToPropertyGraph()
      // Using a dummy author address for now - you can replace this with actual wallet address
      const authorAddress = '0x0000000000000000000000000000000000000000' as `0x${string}`
      
      await saveRank(propertyGraph, authorAddress, {
        title: rankListEntity?.name,
        description: `Rank list with ${graph.relations.length} ranked items`,
      })
      
      alert('✅ Rank saved successfully to database!')
    } catch (error: any) {
      console.error('Save error:', error)
      alert(`❌ Failed to save rank: ${error.message}`)
    }
  }


  const unrankedItems = getUnrankedItems()
  const itemCount = getItemEntities().length
  const rankListCount = graph.entities.filter((e): e is RankListEntity => 'rank_type' in e && e.rank_type === 'weighted_rank').length

  // Tier mode - existing drag and drop interface
  return (
    <div className="app">
      <div className="header">
        <div className="header-left">
          <button className="back-button" onClick={handleBackToModeSelection}>
            ← Back
          </button>
          <h1>🎯 {rankListEntity.name}</h1>
          <span className="mode-badge">Tier Mode</span>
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
          <strong>Entities:</strong> {itemCount} items, {rankListCount} rank list
        </div>
        <div className="graph-stat">
          <strong>Relations:</strong> {graph.relations.length}
        </div>
        <div className="graph-stat">
          <strong>Rank List:</strong> {rankListEntity.name}
        </div>
      </div>

      <div className="tier-list">
        {tierMetadata.map(tier => {
          const tieredItems = getItemsForTierScore(tier.score)
          return (
            <div key={tier.label} className="tier-row">
              <div className="tier-label" style={{ backgroundColor: tier.color }}>
                <div className="tier-name">{tier.label}</div>
                <div className="tier-score">({tier.score})</div>
              </div>
              <div
                className={`tier-content ${draggedItem ? 'drag-active' : ''}`}
                onDragOver={handleDragOver}
                onDrop={() => handleDrop(tier.score)}
              >
                {tieredItems.length === 0 && (
                  <div className="empty-tier-message">Drop items here</div>
                )}
                {tieredItems.map(item => (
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
          )
        })}
      </div>

      <div className="unranked-section">
        <h2>Unranked Items</h2>
        <div
          className={`unranked-pool ${draggedItem ? 'drag-active' : ''}`}
          onDragOver={handleDragOver}
          onDrop={() => handleDrop(null)}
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
  )
}

export default App
